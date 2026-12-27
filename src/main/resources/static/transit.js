const ns = 'http://www.w3.org/2000/svg';
const element = id => document.getElementById(id);
const map = element('map');
const svg = element('map-svg');
const search = element('stop-search');
const stops = new Map();
const nodes = new Map();
const motionPlans = new Map();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let motionFrame;
let routes = [];
let vehicles = [];
let mode = '';
let routeFilter = '';
let selection = {};
let selectionOrigin;
let followedVehicle;
let zoom = 1;
let center = { x: 500, y: 325 };
let pointer;

function tag(name, text, className) {
    const node = document.createElement(name);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
}

function shape(name, attrs = {}) {
    const node = document.createElementNS(ns, name);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    return node;
}

function worldX(longitude) {
    return (longitude + 180) / 360;
}

function worldY(latitude) {
    const radians = latitude * Math.PI / 180;
    return (1 - Math.asinh(Math.tan(radians)) / Math.PI) / 2;
}

const west = worldX(10.13);
const north = worldY(36.91);
const worldWidth = worldX(10.37) - west;
const worldHeight = worldY(36.75) - north;
const tiles = new Map();
let tileFrame;

function project(point) {
    return {
        x: (worldX(point.longitude) - west) / worldWidth * 1000,
        y: (worldY(point.latitude) - north) / worldHeight * 650
    };
}

function drawBasemap() {
    const { width, height } = viewSize();
    const visibleWest = west + (center.x - width / 2) / 1000 * worldWidth;
    const visibleEast = visibleWest + width / 1000 * worldWidth;
    const visibleNorth = north + (center.y - height / 2) / 650 * worldHeight;
    const visibleSouth = visibleNorth + height / 650 * worldHeight;
    const level = Math.max(11, Math.min(15,
        Math.round(Math.log2(map.clientWidth / (256 * (visibleEast - visibleWest))))));
    const count = 2 ** level;
    const visible = new Set();
    for (let x = Math.floor(visibleWest * count); x < Math.ceil(visibleEast * count); x++) {
        for (let y = Math.floor(visibleNorth * count); y < Math.ceil(visibleSouth * count); y++) {
            const key = level + '/' + x + '/' + y;
            visible.add(key);
            if (tiles.has(key)) continue;
            const tile = shape('image', {
                x: (x / count - west) / worldWidth * 1000,
                y: (y / count - north) / worldHeight * 650,
                width: 1000 / (count * worldWidth),
                height: 650 / (count * worldHeight),
                preserveAspectRatio: 'none',
                href: 'https://tile.openstreetmap.org/' + key + '.png'
            });
            tile.addEventListener('error', () => { tile.dataset.failed = 'true'; updateBasemapStatus(); });
            tile.addEventListener('load', updateBasemapStatus);
            tiles.set(key, tile);
            element('basemap').append(tile);
        }
    }
    for (const [key, tile] of tiles) {
        if (visible.has(key)) continue;
        tile.remove();
        tiles.delete(key);
    }
    updateBasemapStatus();
}

function updateBasemapStatus() {
    element('basemap-status').hidden = ![...tiles.values()].some(tile => tile.dataset.failed);
}

function scheduleBasemap() {
    cancelAnimationFrame(tileFrame);
    tileFrame = requestAnimationFrame(drawBasemap);
}

function showSelection(type, id) {
    const panel = element('detail-panel');
    const opening = panel.hidden;
    if (opening) selectionOrigin = document.activeElement;
    if (type !== 'vehicle' || id !== followedVehicle) stopFollowing();
    selection = { type, id };
    panel.hidden = false;
    updateFollowButton();
    element('detail-kind').textContent = type === 'vehicle' ? 'Vehicle details' : 'Stop arrivals';
    updateSelection();
    renderPanel();
    if (opening) element('predictions').querySelector('h2')?.focus({ preventScroll: true });
}

function closeSelection() {
    if (!selection.type) return;
    selection = {};
    stopFollowing();
    element('detail-panel').hidden = true;
    element('predictions').replaceChildren();
    updateSelection();
    if (selectionOrigin?.isConnected && selectionOrigin !== document.body) {
        selectionOrigin.focus({ preventScroll: true });
    } else {
        search.focus({ preventScroll: true });
    }
}

function updateSelection() {
    const selectedVehicle = selection.type === 'vehicle' && vehicles.find(vehicle => vehicle.id === selection.id);
    const selectedRoute = selectedVehicle && routes.find(route => route.id === selectedVehicle.route);
    const stopIds = new Set(selectedRoute ? selectedRoute.stops.map(stop => stop.id) : []);
    const lines = element('route-lines');
    const vehicleLayer = element('map-vehicles');
    svg.classList.toggle('route-focused', Boolean(selectedRoute));
    for (const line of lines.children) {
        line.classList.toggle('active-route', line.dataset.route === selectedRoute?.id);
    }
    const activeLine = lines.querySelector('.active-route');
    if (activeLine && lines.lastElementChild !== activeLine) lines.append(activeLine);
    for (const group of element('map-stops').children) {
        group.classList.toggle('selected', selection.type === 'stop' && group.dataset.id === selection.id);
        group.classList.toggle('on-route', stopIds.has(group.dataset.id));
    }
    for (const [id, group] of nodes) {
        group.classList.toggle('selected', selectedVehicle?.id === id);
        group.classList.toggle('on-route', group.dataset.route === selectedRoute?.id);
    }
    const activeMarker = selectedVehicle && nodes.get(selectedVehicle.id);
    if (activeMarker && vehicleLayer.lastElementChild !== activeMarker) vehicleLayer.append(activeMarker);
}

function makeInteractive(group, label, activate) {
    group.setAttribute('role', 'button');
    group.setAttribute('tabindex', '0');
    group.setAttribute('aria-label', label);
    group.append(shape('title'));
    group.lastChild.textContent = label;
    group.addEventListener('click', activate);
    group.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            activate();
        }
    });
}

function shown(route) {
    return (!mode || route.mode === mode) && (!routeFilter || route.id === routeFilter);
}

function renderNetwork() {
    const lines = element('route-lines');
    const stopLayer = element('map-stops');
    const legend = element('legend');
    lines.replaceChildren();
    stopLayer.replaceChildren();
    legend.replaceChildren();
    const visibleStops = new Set();
    for (const route of routes) {
        if (shown(route)) {
            const points = route.segments.flatMap(segment => segment.points).map(project).map(point => point.x + ',' + point.y).join(' ');
            const lineGroup = shape('g', { class: 'route-line', 'data-route': route.id });
            lineGroup.append(shape('polyline', { class: 'route-casing', points, stroke: 'white',
                'vector-effect': 'non-scaling-stroke' }));
            lineGroup.append(shape('polyline', { class: 'route-color', points, stroke: route.color,
                'vector-effect': 'non-scaling-stroke', ...(route.mode === 'Train' ? { 'stroke-dasharray': '9 5' } : {}) }));
            lines.append(lineGroup);
            route.stops.forEach(stop => visibleStops.add(stop.id));
        }
        if (!mode || route.mode === mode) {
            const button = tag('button', '');
            button.type = 'button';
            button.setAttribute('aria-pressed', routeFilter === route.id);
            button.title = route.name;
            const swatch = tag('i', '');
            swatch.style.backgroundColor = route.color;
            button.append(swatch, document.createTextNode(route.id + ' ' + route.mode));
            button.addEventListener('click', () => {
                routeFilter = routeFilter === route.id ? '' : route.id;
                if (selection.type === 'vehicle' && routeFilter && vehicles.find(vehicle => vehicle.id === selection.id)?.route !== routeFilter) closeSelection();
                renderNetwork();
                renderVehicles();
                renderPanel();
            });
            legend.append(button);
        }
    }
    for (const id of visibleStops) {
        const stop = stops.get(id);
        const { x, y } = project(stop);
        const group = shape('g', { class: 'stop-node', transform: 'translate(' + x + ' ' + y + ')' });
        group.dataset.id = id;
        placeMarker(group, x, y);
        group.append(shape('circle', { r: 14, fill: 'transparent' }));
        group.append(shape('circle', { class: 'stop-dot', r: 6, fill: '#fff', stroke: '#526a85', 'stroke-width': 2.5 }));
        makeInteractive(group, stop.name + ' stop', () => showSelection('stop', id));
        stopLayer.append(group);
    }
    updateSelection();
}

function renderVehicles() {
    const layer = element('map-vehicles');
    const visible = vehicles.filter(vehicle => shown(routes.find(route => route.id === vehicle.route)));
    const ids = new Set(visible.map(vehicle => vehicle.id));
    for (const [id, node] of nodes) {
        if (!ids.has(id)) {
            node.remove();
            nodes.delete(id);
            motionPlans.delete(id);
        }
    }
    for (const vehicle of visible) {
        let group = nodes.get(vehicle.id);
        const route = routes.find(candidate => candidate.id === vehicle.route);
        if (!group) {
            group = shape('g', { class: 'vehicle-node', 'data-route': vehicle.route });
            const markerWidth = vehicle.id.length * 8 + 17;
            group.append(shape('rect', { class: 'vehicle-outline', x: -markerWidth / 2, y: -16, width: markerWidth, height: 28,
                rx: 9, fill: route.color, stroke: 'white', 'stroke-width': 2.5 }));
            const label = shape('text', { x: 0, y: 3, 'text-anchor': 'middle', fill: 'white' });
            label.textContent = vehicle.id;
            group.append(label);
            makeInteractive(group, vehicle.mode + ' ' + vehicle.id, () => showSelection('vehicle', vehicle.id));
            nodes.set(vehicle.id, group);
            layer.append(group);
        }
        if (!group.dataset.x) {
            const { x, y } = project(vehicle);
            placeMarker(group, x, y, true);
        }
    }
    updateSelection();
}

function updateMotion() {
    const started = performance.now();
    for (const vehicle of vehicles) {
        const marker = nodes.get(vehicle.id);
        if (!marker) continue;
        const position = project(vehicle);
        if (reducedMotion.matches || !vehicle.motion.length) {
            placeMarker(marker, position.x, position.y, true);
            continue;
        }
        const from = { x: Number(marker.dataset.x), y: Number(marker.dataset.y), offsetMs: 0 };
        const frames = [from, ...vehicle.motion.map(point => ({ ...project(point), offsetMs: point.offsetMs }))];
        motionPlans.set(vehicle.id, { started, frames, index: 0 });
    }
    centerOnVehicle();
    if (!motionFrame && motionPlans.size) motionFrame = requestAnimationFrame(animateVehicles);
}

function animateVehicles(now) {
    motionFrame = undefined;
    for (const [id, plan] of motionPlans) {
        const marker = nodes.get(id);
        const elapsed = now - plan.started;
        const frames = plan.frames;
        if (!marker || reducedMotion.matches) {
            motionPlans.delete(id);
            continue;
        }
        while (plan.index + 1 < frames.length && elapsed >= frames[plan.index + 1].offsetMs) {
            plan.index++;
        }
        const from = frames[plan.index];
        const to = frames[plan.index + 1];
        if (!to) {
            placeMarker(marker, from.x, from.y, true);
            motionPlans.delete(id);
            continue;
        }
        const fraction = Math.max(0, (elapsed - from.offsetMs) / (to.offsetMs - from.offsetMs));
        placeMarker(marker, from.x + (to.x - from.x) * fraction, from.y + (to.y - from.y) * fraction, true);
    }
    centerOnVehicle();
    if (motionPlans.size) motionFrame = requestAnimationFrame(animateVehicles);
}

function eta(seconds) {
    if (seconds === 0) return 'Now';
    if (seconds < 60) return 'Under 1 min';
    return Math.ceil(seconds / 60) + ' min';
}

function badge(route) {
    const node = tag('span', route.id, 'route-badge');
    node.style.backgroundColor = route.color;
    return node;
}

function updatePanel(parent, fresh) {
    parent.replaceChildren(...fresh);
}

function renderPanel() {
    if (!selection.type) return;
    const panel = element('predictions');
    const vehicle = selection.type === 'vehicle' && vehicles.find(item => item.id === selection.id);
    if (vehicle) {
        const route = routes.find(item => item.id === vehicle.route);
        const stopLink = tag('button', 'View arrivals at ' + vehicle.nextStop, 'side-link');
        stopLink.addEventListener('click', () => {
            showSelection('stop', vehicle.nextStopId);
            panel.querySelector('h2')?.focus();
        });
        const heading = tag('h2', vehicle.destination);
        heading.tabIndex = -1;
        const identity = tag('div', '', 'vehicle-identity');
        identity.append(badge(route), tag('span', vehicle.mode + ' · ' + vehicle.id));
        const timeline = tag('ol', '', 'journey');
        for (const prediction of vehicle.predictions.slice(0, 6)) {
            const stop = stops.get(prediction.stopId);
            const row = tag('li');
            const name = tag('button', stop.name);
            name.addEventListener('click', () => showSelection('stop', stop.id));
            row.append(name, tag('strong', eta(prediction.seconds)));
            timeline.append(row);
            if (stop.name === vehicle.destination) break;
        }
        const statusText = vehicle.stopped
            ? vehicle.state + ' · Departs in ' + countdown(vehicle.departureSeconds)
            : vehicle.state;
        const serviceStatus = tag('p', statusText, 'vehicle-status');
        serviceStatus.classList.toggle('paused', vehicle.stopped);
        const speed = tag('div', '', 'speed-reading');
        speed.append(tag('span', 'Current speed', 'speed-caption'),
            tag('strong', String(vehicle.speedKph)),
            tag('span', 'km/h', 'speed-unit'));
        const service = tag('div', '', 'vehicle-telemetry');
        service.append(speed, serviceStatus);
        updatePanel(panel, [identity, heading, service, tag('p', 'Upcoming stops', 'panel-kicker journey-heading'),
            timeline, stopLink]);
        return;
    }
    const stop = stops.get(selection.id);
    if (!stop) return;
    const arrivals = vehicles.filter(vehicle => shown(routes.find(route => route.id === vehicle.route)))
        .flatMap(vehicle => vehicle.predictions.filter(item => item.stopId === stop.id)
            .map(item => ({ ...item, vehicle })))
        .sort((a, b) => a.seconds - b.seconds).slice(0, 6);
    const list = tag('ul', '', 'arrival-list');
    for (const entry of arrivals) {
        const route = routes.find(item => item.id === entry.vehicle.route);
        const row = tag('li');
        const detail = tag('div');
        const link = tag('button', entry.destination);
        link.addEventListener('click', () => {
            showSelection('vehicle', entry.vehicle.id);
            panel.querySelector('h2')?.focus();
        });
        detail.append(link, tag('small', entry.vehicle.mode + ' · ' + entry.vehicle.id));
        row.append(badge(route), detail, tag('strong', eta(entry.seconds)));
        list.append(row);
    }
    const heading = tag('h2', stop.name);
    heading.tabIndex = -1;
    const lineCount = routes.filter(route => route.stops.some(item => item.id === stop.id)).length;
    updatePanel(panel, [tag('p', 'Upcoming arrivals', 'panel-kicker'), heading,
        tag('p', lineCount + (lineCount === 1 ? ' route serves this stop.' : ' routes serve this stop.'), 'muted'),
        arrivals.length ? list : tag('p', 'No arrivals match the current filters.', 'muted')]);
}

function normalize(value) {
    return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

function renderSearch() {
    const results = element('stop-results');
    const value = normalize(search.value.trim());
    results.replaceChildren();
    results.hidden = !value;
    if (!value) return;
    const options = [...stops.values()].filter(stop => normalize(stop.name).includes(value)).slice(0, 8);
    if (!options.length) results.append(tag('li', 'No matching stops.'));
    for (const stop of options) {
        const row = tag('li');
        const button = tag('button', stop.name);
        button.type = 'button';
        button.addEventListener('click', () => {
            if (!routes.some(route => shown(route) && route.stops.some(item => item.id === stop.id))) {
                mode = '';
                routeFilter = '';
                updateModes();
                renderNetwork();
                renderVehicles();
            }
            search.value = '';
            results.hidden = true;
            showSelection('stop', stop.id);
            element('predictions').querySelector('h2')?.focus();
        });
        row.append(button);
        results.append(row);
    }
}

function updateModes() {
    element('modes').querySelectorAll('button').forEach(button =>
        button.setAttribute('aria-pressed', button.dataset.mode === mode));
}

function countdown(seconds) {
    return seconds < 60 ? seconds + ' s' : Math.floor(seconds / 60) + ' min ' + (seconds % 60) + ' s';
}

function updateFollowButton() {
    const button = element('follow-vehicle');
    button.hidden = selection.type !== 'vehicle';
    const active = selection.type === 'vehicle' && followedVehicle === selection.id;
    button.setAttribute('aria-pressed', String(active));
    button.textContent = active ? 'Stop following' : 'Follow';
}

function stopFollowing() {
    followedVehicle = undefined;
    updateFollowButton();
}

function centerOnVehicle() {
    if (!followedVehicle) return;
    const marker = nodes.get(followedVehicle);
    if (!marker) return;
    const { width, height } = viewSize();
    const x = Number(marker.dataset.x) + (map.clientWidth < 700 ? 0 : width * .08);
    const y = Number(marker.dataset.y) + (map.clientWidth < 700 ? height * .13 : 0);
    if (Math.abs(center.x - x) < .001 && Math.abs(center.y - y) < .001) return;
    center = { x, y };
    viewport(false);
}

function viewSize() {
    const ratio = (map.clientWidth / Math.max(1, map.clientHeight)) * worldHeight * 1000 / (worldWidth * 650);
    return {
        width: Math.max(1000, 650 * ratio) / zoom,
        height: Math.max(650, 1000 / ratio) / zoom
    };
}

function placeMarker(group, x, y, raised = false) {
    group.dataset.x = x;
    group.dataset.y = y;
    group.dataset.raised = String(raised);
    const scale = viewSize().width / Math.max(1, map.clientWidth);
    group.setAttribute('transform', 'translate(' + x + ' ' + y + ') scale(' + scale + ')' +
        (raised ? ' translate(0 -15)' : ''));
}

function viewport(resizeMarkers = true) {
    const { width, height } = viewSize();
    center.x = Math.max(50, Math.min(950, center.x));
    center.y = Math.max(35, Math.min(615, center.y));
    svg.setAttribute('viewBox', [center.x - width / 2, center.y - height / 2, width, height].join(' '));
    if (resizeMarkers) {
        for (const marker of svg.querySelectorAll('[data-x][data-y]')) {
            placeMarker(marker, Number(marker.dataset.x), Number(marker.dataset.y), marker.dataset.raised === 'true');
        }
    }
    scheduleBasemap();
}

element('zoom-in').onclick = () => { zoom = Math.min(3, zoom + 0.35); viewport(); };
element('zoom-out').onclick = () => { zoom = Math.max(1, zoom - 0.35); viewport(); };
element('zoom-reset').onclick = () => { stopFollowing(); zoom = 1; center = { x: 500, y: 325 }; viewport(); };
map.addEventListener('pointerdown', event => {
    if (event.button !== 0 || event.target.closest('button,[role=button]')) return;
    pointer = { x: event.clientX, y: event.clientY, id: event.pointerId };
    map.setPointerCapture(event.pointerId);
});
map.addEventListener('pointermove', event => {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (followedVehicle) stopFollowing();
    const { width, height } = viewSize();
    center.x -= (event.clientX - pointer.x) * width / map.clientWidth;
    center.y -= (event.clientY - pointer.y) * height / map.clientHeight;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    viewport();
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    map.addEventListener(type, () => { pointer = undefined; });
}
search.addEventListener('input', renderSearch);
search.addEventListener('keydown', event => {
    if (event.key === 'Enter') element('stop-results').querySelector('button')?.click();
    if (event.key === 'Escape') { search.value = ''; renderSearch(); }
});
element('modes').addEventListener('click', event => {
    const button = event.target.closest('button[data-mode]');
    if (!button) return;
    mode = button.dataset.mode;
    routeFilter = '';
    if (selection.type === 'vehicle' && mode && vehicles.find(vehicle => vehicle.id === selection.id)?.mode !== mode) closeSelection();
    updateModes();
    renderNetwork();
    renderVehicles();
    renderPanel();
});
function status(label, stale) {
    const connection = element('connection');
    connection.dataset.stale = String(stale);
    connection.replaceChildren(tag('i'), document.createTextNode(label));
}
async function json(url) {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error('Request failed: ' + response.status);
    return response.json();
}
async function refresh() {
    try {
        if (!routes.length) {
            ({ routes } = await json('/api/network'));
            routes.forEach(route => route.stops.forEach(stop => stops.set(stop.id, stop)));
            renderNetwork();
        }
        ({ vehicles } = await json('/api/live'));
        renderVehicles();
        updateMotion();
        if (!element('predictions').contains(document.activeElement) || !document.activeElement.matches('button')) renderPanel();
        status(vehicles.length + ' vehicles', false);
    } catch {
        status('Feed unavailable · retrying', true);
    } finally {
        setTimeout(refresh, 2000);
    }
}
element('follow-vehicle').addEventListener('click', () => {
    if (selection.type !== 'vehicle') return;
    if (followedVehicle === selection.id) {
        stopFollowing();
        return;
    }
    followedVehicle = selection.id;
    zoom = Math.max(zoom, 1.5);
    updateFollowButton();
    centerOnVehicle();
    viewport();
});
element('close-details').addEventListener('click', closeSelection);
document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && event.target !== search) closeSelection();
});
map.addEventListener('wheel', event => {
    event.preventDefault();
    zoom = Math.min(3, Math.max(1, zoom * (event.deltaY < 0 ? 1.12 : 1 / 1.12)));
    viewport();
}, { passive: false });
viewport();
addEventListener('resize', viewport);
refresh();
