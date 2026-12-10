import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

const API_URL = "https://fakestoreapi.com/products";
const SIZES = ["S", "M", "L", "XL"];
const CAT_RU = {
    all: "Все",
    "men's clothing": "Мужская одежда",
    "women's clothing": "Женская одежда",
    jewelery: "Украшения",
    electronics: "Электроника",
};

const $ = (id) => document.getElementById(id);
const els = {
    grid: $("grid"), loader: $("loader"), status: $("status"), cats: $("categories"),
    search: $("search"), sort: $("sort"), min: $("min"), max: $("max"), onlyFav: $("only-fav"),
    favToggle: $("fav-toggle"), favCount: $("fav-count"), cartOpen: $("cart-open"),
    cartCount: $("cart-count"), cartSection: $("cart-section"),
    cartItems: $("cart-items"), cartTotal: $("cart-total"), checkout: $("checkout"),
    modal: $("modal"), modalInfo: $("modal-info"), modalClose: $("modal-close"),
    spin: $("spin-toggle"), toast: $("toast"), viewer: $("viewer"),
    pay: $("pay"), payClose: $("pay-close"), phone: $("phone"), volBtn: $("vol-up"),
    payAmount: $("pay-amount"), delivery: $("delivery"), deliveryTitle: $("delivery-title"),
    deliveryStatus: $("delivery-status"), road: $("road"), payDone: $("pay-done"),
};

const load = (key, fallback) => {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
};

const state = {
    products: [],
    category: "all",
    search: "",
    min: null,
    max: null,
    sort: "default",
    onlyFav: false,
    fav: load("kb_fav", []),
    cart: load("kb_cart", []),
    current: null,
    size: "M",
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
})[c]);
const fmt = (n) => `$${Number(n).toFixed(2)}`;
const isFav = (id) => state.fav.includes(id);
const findProduct = (id) => state.products.find((p) => p.id === id);

function save() {
    localStorage.setItem("kb_fav", JSON.stringify(state.fav));
    localStorage.setItem("kb_cart", JSON.stringify(state.cart));
}

function toast(msg) {
    els.toast.textContent = msg;
    els.toast.classList.add("show");
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => els.toast.classList.remove("show"), 1800);
}

/* ---------- Каталог, фильтры, сортировка ---------- */

function renderCategories() {
    const cats = ["all", ...new Set(state.products.map((p) => p.category))];
    els.cats.innerHTML = cats.map((c) => `
        <button class="chip ${c === state.category ? "active" : ""}" data-cat="${esc(c)}">
            ${esc(CAT_RU[c] || c)}
        </button>`).join("");
}

function visibleProducts() {
    const q = state.search.trim().toLowerCase();
    const sorters = {
        "price-asc": (a, b) => a.price - b.price,
        "price-desc": (a, b) => b.price - a.price,
        "rating-desc": (a, b) => b.rating.rate - a.rating.rate,
        name: (a, b) => a.title.localeCompare(b.title),
    };
    const list = state.products.filter((p) =>
        (state.category === "all" || p.category === state.category) &&
        (!q || p.title.toLowerCase().includes(q)) &&
        (state.min === null || p.price >= state.min) &&
        (state.max === null || p.price <= state.max) &&
        (!state.onlyFav || isFav(p.id))
    );
    if (sorters[state.sort]) list.sort(sorters[state.sort]);
    return list;
}

function renderGrid() {
    const list = visibleProducts();
    els.status.textContent = list.length ? `Найдено товаров: ${list.length}` : "Ничего не найдено. Измените фильтры.";
    els.grid.innerHTML = list.map((p, i) => `
        <article class="card" style="animation-delay:${Math.min(i, 12) * 60}ms" data-id="${p.id}">
            <button class="fav ${isFav(p.id) ? "on" : ""}" data-fav="${p.id}" aria-label="В избранное">♥</button>
            <div class="card-img"><img src="${esc(p.image)}" alt="" loading="lazy"></div>
            <div class="card-body">
                <span class="badge">${esc(CAT_RU[p.category] || p.category)}</span>
                <h3>${esc(p.title)}</h3>
                <div class="card-meta">
                    <span class="price">${fmt(p.price)}</span>
                    <span class="rating">★ ${p.rating.rate}</span>
                </div>
                <span class="view3d">Открыть и покрутить →</span>
            </div>
        </article>`).join("");
    updateCounters();
}

function updateCounters() {
    els.favCount.textContent = state.fav.length;
    els.cartCount.textContent = state.cart.reduce((s, i) => s + i.qty, 0);
}

function toggleFav(id) {
    state.fav = isFav(id) ? state.fav.filter((x) => x !== id) : [...state.fav, id];
    save();
    renderGrid();
    if (state.current && state.current.id === id) renderModalInfo();
    toast(isFav(id) ? "Добавлено в избранное ♥" : "Убрано из избранного");
}

/* ---------- 3D сцена ---------- */

let renderer, scene, camera, controls, currentModel;

function initViewer() {
    if (renderer) return true;
    try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
        els.viewer.innerHTML = `<p class="no3d">3D недоступно в этом браузере</p>`;
        return false;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    els.viewer.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
    camera.position.set(0, 0.6, 5.6);

    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 2.5;
    controls.maxDistance = 8;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 2;

    scene.add(new THREE.HemisphereLight(0xffffff, 0x334155, 1.3));
    const key = new THREE.DirectionalLight(0xffffff, 2.2);
    key.position.set(3, 5, 4);
    key.castShadow = true;
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x7c5cff, 1.8);
    rim.position.set(-4, 2, -3);
    scene.add(rim);

    const floor = new THREE.Mesh(
        new THREE.CircleGeometry(3, 64),
        new THREE.ShadowMaterial({ opacity: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1.6;
    floor.receiveShadow = true;
    scene.add(floor);

    const resize = () => {
        const w = els.viewer.clientWidth, h = els.viewer.clientHeight;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
    };
    new ResizeObserver(resize).observe(els.viewer);

    const loop = () => {
        currentModel?.userData.tick?.(now());
        controls.update();
        renderer.render(scene, camera);
        requestAnimationFrame(loop);
    };
    loop();
    return true;
}

/* ---------- 3D модели товаров ----------
   Каждая модель строится из геометрии по типу товара и
   получает фотографию товара на лицевой стороне. */

const textureLoader = new THREE.TextureLoader();
textureLoader.crossOrigin = "anonymous";

const dominantColor = (p) => {
    const hue = ((p.id * 47) % 360) / 360;
    return new THREE.Color().setHSL(hue, 0.3, 0.5);
};

function photoMaterial(url, side = THREE.FrontSide) {
    const tex = textureLoader.load(url);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, metalness: 0.02, side });
}

const mesh = (geo, mat, pos = [0, 0, 0], rot = [0, 0, 0]) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(...pos);
    m.rotation.set(...rot);
    m.castShadow = true;
    m.receiveShadow = true;
    return m;
};

// проекция фото на плоскость XY, чтобы картинка ложилась на лицевую сторону
function planarUV(geo) {
    geo.computeBoundingBox();
    const { min, max } = geo.boundingBox;
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
        uv[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x);
        uv[i * 2 + 1] = (pos.getY(i) - min.y) / (max.y - min.y);
    }
    geo.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    return geo;
}

// силуэт футболки / лонгслива / куртки с рукавами
function shirtGeo(sleeve) {
    const right =
        sleeve === "long"
            ? [[0.45, 1.0], [0.95, 0.85], [1.25, -0.75], [0.95, -0.85], [0.7, 0.3], [0.66, -1.05]]
            : sleeve === "short"
            ? [[0.45, 1.0], [0.95, 0.8], [1.2, 0.4], [0.8, 0.2], [0.66, -1.05]]
            : [[0.45, 1.0], [0.66, -1.05]];
    const left = right.slice().reverse().map(([x, y]) => [-x, y]);
    const shape = new THREE.Shape([...right, ...left].map(([x, y]) => new THREE.Vector2(x, y)));
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.2, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2, curveSegments: 2,
    });
    geo.center();
    return planarUV(geo);
}

function buildClothing(t, M) {
    const isJacket = /jacket|coat|raincoat|windbreaker|hood|leather|parka|outdoor/.test(t);
    const sleeve = isJacket || /long|henley|raglan/.test(t)
        ? "long"
        : /tank|sleeveless/.test(t) ? "none" : "short";
    const top = isJacket ? 1.25 : 1.0;

    const g = new THREE.Group();
    const body = mesh(shirtGeo(sleeve), [M.photo, M.base]);
    if (isJacket) body.scale.set(1.1, 1.25, 1.1);
    g.add(body);

    // воротник / горловина
    g.add(mesh(new THREE.TorusGeometry(0.26, 0.06, 14, 40), M.dark, [0, top, 0.05], [Math.PI / 2, 0, 0]));

    if (/henley/.test(t)) {
        g.add(mesh(new THREE.BoxGeometry(0.16, 0.6, 0.02), M.dark, [0, 0.55, 0.22]));
        [0.75, 0.5, 0.25].forEach((y) => g.add(mesh(new THREE.SphereGeometry(0.035, 10, 10), M.white, [0, y, 0.24])));
    }

    if (isJacket) {
        g.add(mesh(new THREE.BoxGeometry(0.03, 2.4, 0.03), M.steel, [0, 0, 0.23]));
        g.add(mesh(new THREE.BoxGeometry(0.45, 0.4, 0.05), M.dark, [-0.45, -0.6, 0.24]));
        g.add(mesh(new THREE.BoxGeometry(0.45, 0.4, 0.05), M.dark, [0.45, -0.6, 0.24]));
        g.add(mesh(new THREE.BoxGeometry(0.8, 0.12, 0.08), M.dark, [0, 1.35, 0.1]));
    }
    return g;
}

function buildJewelry(t, p, M) {
    const g = new THREE.Group();
    const metal = /silver|steel|platinum|white gold|diamond|cushion|bridal|halo|ring/.test(t) && !/gold &|gold &/.test(t)
        ? M.steel
        : M.gold;

    if (/tunnel|plug|pierc|earring|owl|double/.test(t)) {
        // пирсинг-туннели: открытые цилиндры с ободками
        const rose = /rose/.test(t);
        const mat = (rose ? M.rose : metal).clone();
        mat.side = THREE.DoubleSide;
        [-0.8, 0.8].forEach((x) => {
            g.add(mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.35, 40, 1, true), mat, [x, 0, 0], [Math.PI / 2, 0, 0]));
            g.add(mesh(new THREE.TorusGeometry(0.6, 0.07, 16, 48), rose ? M.rose : metal, [x, 0, 0.18]));
            g.add(mesh(new THREE.TorusGeometry(0.6, 0.07, 16, 48), rose ? M.rose : metal, [x, 0, -0.18]));
        });
    } else if (/bracelet|chain|dragon|naga|bangle/.test(t)) {
        // браслет-цепь со звеньями и застёжкой
        g.add(mesh(new THREE.TorusGeometry(1.0, 0.13, 20, 160), metal));
        for (let i = 0; i < 36; i++) {
            const a = (i / 36) * Math.PI * 2;
            g.add(mesh(new THREE.TorusGeometry(0.1, 0.035, 8, 16), metal,
                [Math.cos(a), Math.sin(a), 0], [0, 0, a + (i % 2 ? Math.PI / 2 : 0)]));
        }
        g.add(mesh(new THREE.BoxGeometry(0.34, 0.42, 0.3), metal, [0, 1.05, 0]));
    } else {
        // кольцо с камнями (паве) и основным камнем
        g.add(mesh(new THREE.TorusGeometry(0.9, 0.1, 32, 128), metal));
        for (let i = 0; i < 40; i++) {
            const a = (i / 40) * Math.PI * 2;
            g.add(mesh(new THREE.SphereGeometry(0.055, 12, 12), M.gem, [Math.cos(a) * 0.9, Math.sin(a) * 0.9, 0.1]));
        }
        if (/cushion|halo|diamond|bridal|engagement|princess|solitaire/.test(t) || p.price > 100) {
            const stone = mesh(new THREE.OctahedronGeometry(0.34), M.gem, [0, 1.15, 0]);
            stone.scale.set(1, 1.1, 0.75);
            g.add(stone);
            for (let i = 0; i < 20; i++) {
                const a = (i / 20) * Math.PI * 2;
                g.add(mesh(new THREE.SphereGeometry(0.045, 10, 10), M.gem, [Math.cos(a) * 0.45, 1.0 + Math.sin(a) * 0.12, 0.05]));
            }
        }
    }
    return g;
}

function buildElectronics(t, M) {
    const g = new THREE.Group();

    if (/monitor|display|acer|samsung|curved|qled|ultrawide/.test(t)) {
        const curved = /curved|ultrawide|49|qled|chg/.test(t);
        const frame = curved ? M.black : M.black;
        if (curved) {
            // изогнутый экран с фото по дуге
            const r = 3.0;
            const screen = mesh(
                new THREE.CylinderGeometry(r, r, 1.5, 64, 1, true, -0.5, 1.0),
                photoMaterial(M.url, THREE.DoubleSide),
                [0, 0.4, -r]
            );
            g.add(screen);
            g.add(mesh(new THREE.BoxGeometry(0.25, 0.9, 0.12), frame, [0, -0.45, -0.2]));
            g.add(mesh(new THREE.BoxGeometry(1.5, 0.08, 0.6), frame, [0, -0.95, -0.2]));
        } else {
            g.add(mesh(new THREE.BoxGeometry(2.6, 1.6, 0.12), frame, [0, 0.45, 0]));
            g.add(mesh(new THREE.PlaneGeometry(2.46, 1.46), M.photo, [0, 0.45, 0.07]));
            g.add(mesh(new THREE.BoxGeometry(0.25, 0.9, 0.12), frame, [0, -0.4, -0.05]));
            g.add(mesh(new THREE.CylinderGeometry(0.65, 0.7, 0.06, 40), frame, [0, -0.88, 0]));
        }
    } else {
        // накопители: SSD (широкие), внешние жёсткие диски (портретные)
        const isSSD = /ssd|sandisk|silicon|internal/.test(t);
        const portable = /elements|gaming|portable|external|hard drive|playstation/.test(t);
        const w = isSSD ? 2.4 : 1.6;
        const h = isSSD ? 1.6 : 2.2;
        const d = portable ? 0.5 : 0.22;
        const body = mesh(new THREE.BoxGeometry(w, h, d), [M.black, M.black, M.black, M.black, M.photo, M.black]);
        g.add(body);
        if (/gaming|playstation/.test(t)) {
            g.add(mesh(new THREE.BoxGeometry(0.12, h, d + 0.04), M.blue, [-w / 2, 0, 0]));
        }
    }
    return g;
}

function buildBag(M) {
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(1.5, 1.6, 0.6), [M.base, M.base, M.base, M.base, M.photo, M.base], [0, -0.15, 0]));
    g.add(mesh(new THREE.BoxGeometry(1.52, 0.7, 0.66), M.dark, [0, 0.55, 0]));
    g.add(mesh(new THREE.TorusGeometry(0.3, 0.05, 12, 24, Math.PI), M.dark, [0, 1.05, 0]));
    g.add(mesh(new THREE.BoxGeometry(0.15, 0.9, 0.08), M.dark, [-0.35, -0.7, 0.34]));
    g.add(mesh(new THREE.BoxGeometry(0.15, 0.9, 0.08), M.dark, [0.35, -0.7, 0.34]));
    return g;
}

// подгоняет модель под одинаковый размер в окне просмотра и центрирует её
function fit(obj, target = 2.6) {
    const box = new THREE.Box3().setFromObject(obj);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    obj.position.sub(center);
    const holder = new THREE.Group();
    holder.add(obj);
    holder.scale.setScalar(target / Math.max(size.x, size.y, size.z));
    return holder;
}

function buildModel(p) {
    const t = p.title.toLowerCase();
    const c = p.category;
    const color = dominantColor(p);
    const photoUrl = p.image;

    const M = {
        url: photoUrl,
        photo: photoMaterial(photoUrl),
        base: new THREE.MeshStandardMaterial({ color, roughness: 0.65 }),
        dark: new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(0.55), roughness: 0.7 }),
        white: new THREE.MeshStandardMaterial({ color: 0xf3f4f6, roughness: 0.5 }),
        black: new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.35, metalness: 0.2 }),
        blue: new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.5 }),
        steel: new THREE.MeshStandardMaterial({ color: 0xd9dee7, metalness: 1, roughness: 0.18 }),
        gold: new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 1, roughness: 0.22 }),
        rose: new THREE.MeshStandardMaterial({ color: 0xc08a7e, metalness: 1, roughness: 0.25 }),
        gem: new THREE.MeshStandardMaterial({ color: 0xd9f3ff, metalness: 0.1, roughness: 0.02, emissive: 0x6ee7ff, emissiveIntensity: 0.15 }),
    };

    let obj;
    if (c.includes("clothing")) obj = buildClothing(t, M);
    else if (c === "jewelery") obj = buildJewelry(t, p, M);
    else if (c === "electronics") obj = buildElectronics(t, M);
    else obj = buildBag(M);

    return fit(obj);
}


/* ---------- Живая 3D-вещь из фотографии ---------- */

let touch = { x: 0, y: 0, t: -9 };
const now = () => performance.now() / 1000;

async function reliefModel(p) {
    const blob = await (await fetch(p.image, { cache: "reload" })).blob();
    const img = await createImageBitmap(blob);
    const canvas = (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h });
    const k = 200 / Math.max(img.width, img.height);
    const W = Math.round(img.width * k), H = Math.round(img.height * k);
    const small = canvas(W, H).getContext("2d", { willReadFrequently: true });
    small.drawImage(img, 0, 0, W, H);
    const px = small.getImageData(0, 0, W, H).data;

    // расстояние до края силуэта: по нему «надуваем» объём
    const d = new Float32Array(W * H);
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < W * H; i++) {
        if (px[i * 4 + 3] > 40) { d[i] = 999; r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; n++; }
    }
    const at = (x, y) => (x < 0 || y < 0 || x >= W || y >= H ? 0 : d[y * W + x]);
    for (const dir of [1, -1]) {
        for (let j = 0; j < W * H; j++) {
            const i = dir > 0 ? j : W * H - 1 - j, x = i % W, y = (i / W) | 0;
            if (d[i]) d[i] = Math.min(d[i], at(x - dir, y) + 1, at(x, y - dir) + 1,
                at(x - dir, y - dir) + 1.4, at(x + dir, y - dir) + 1.4);
        }
    }

    const cloth = p.category.includes("clothing");
    const depth = cloth ? 0.17 : p.category === "electronics" ? 0.09 : p.category === "jewelery" ? 0.06 : 0.28;
    const scale = 2.7 / Math.max(W, H);
    const base = new Float32Array(W * H);
    const pos = [], uv = [], idx = [];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, s = Math.min(d[i] / 18, 1);
        base[i] = depth * Math.sqrt(s * (2 - s));
        pos.push((x - W / 2) * scale, (H / 2 - y) * scale, 0);
        uv.push(x / (W - 1), 1 - y / (H - 1));
        if (x < W - 1 && y < H - 1 && (d[i] || d[i + 1] || d[i + W] || d[i + W + 1])) {
            idx.push(i, i + W, i + 1, i + 1, i + W, i + W + 1);
        }
    }

    // оборот: тот же силуэт в основном цвете вещи
    const front = canvas(img.width, img.height);
    front.getContext("2d").drawImage(img, 0, 0);
    const back = canvas(img.width, img.height);
    const bx = back.getContext("2d");
    bx.drawImage(img, 0, 0);
    bx.globalCompositeOperation = "source-atop";
    bx.fillStyle = `rgba(${(r / n) | 0},${(g / n) | 0},${(b / n) | 0},0.94)`;
    bx.fillRect(0, 0, img.width, img.height);

    const group = new THREE.Group();
    const sides = [[front, 1], [back, -1]].map(([source, sign]) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
        geo.setIndex(sign > 0 ? idx : [...idx].reverse());
        const map = new THREE.CanvasTexture(source);
        map.colorSpace = THREE.SRGBColorSpace;
        map.anisotropy = renderer.capabilities.getMaxAnisotropy();
        const mat = new THREE.MeshStandardMaterial({
            map, alphaTest: 0.5, roughness: 0.8, color: 0x666666,
            emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.55,
        });
        const m = new THREE.Mesh(geo, mat);
        m.castShadow = true;
        m.frustumCulled = false;
        group.add(m);
        return { geo, sign };
    });

    // дыхание ткани и волна от прикосновения
    group.userData.tick = (time) => {
        const age = time - touch.t;
        for (const { geo, sign } of sides) {
            const a = geo.attributes.position;
            for (let i = 0; i < a.count; i++) {
                const x = a.getX(i), y = a.getY(i);
                let off = cloth ? Math.sin(time * 1.8 + x * 2.5 + y * 1.5) * 0.045 * (1.4 - y) / 2 : 0;
                if (age < 1.5) {
                    const dist = Math.hypot(x - touch.x, y - touch.y);
                    off += Math.sin(dist * 18 - age * 14) * Math.exp(-dist * 4 - age * 3) * (cloth ? 0.13 : 0.04);
                }
                a.setZ(i, sign * base[i] + off);
            }
            a.needsUpdate = true;
            geo.computeVertexNormals();
        }
    };
    group.userData.tick(0);
    return group;
}

const ray = new THREE.Raycaster();
els.viewer.addEventListener("pointermove", (e) => {
    if (!currentModel || now() - touch.t < 0.18) return;
    const box = els.viewer.getBoundingClientRect();
    ray.setFromCamera(new THREE.Vector2(
        ((e.clientX - box.left) / box.width) * 2 - 1,
        1 - ((e.clientY - box.top) / box.height) * 2), camera);
    const hit = ray.intersectObject(currentModel, true)[0];
    if (!hit) return;
    const point = hit.object.worldToLocal(hit.point);
    touch = { x: point.x, y: point.y, t: now() };
});

let request = 0;
async function showModel(p) {
    if (!initViewer()) return;
    const mine = ++request;
    if (currentModel) scene.remove(currentModel);
    currentModel = null;
    let model;
    try { model = await reliefModel(p); } catch { model = buildModel(p); }
    if (mine !== request) return;
    currentModel = model;
    scene.add(model);
    camera.position.set(0, 0.3, 5.6);
    controls.autoRotate = true;
    controls.autoRotateSpeed = 1.2;
    els.spin.textContent = "⟳ Автоповорот";
}

/* ---------- Окно товара ---------- */

function openProduct(id) {
    const p = findProduct(id);
    if (!p) return;
    state.current = p;
    state.size = "M";
    renderModalInfo();
    showModel(p);
    els.modal.hidden = false;
    document.body.classList.add("no-scroll");
}

function closeModal() {
    els.modal.hidden = true;
    state.current = null;
    document.body.classList.remove("no-scroll");
}

function renderModalInfo() {
    const p = state.current;
    if (!p) return;
    const fav = isFav(p.id);
    els.modalInfo.innerHTML = `
        <span class="badge">${esc(CAT_RU[p.category] || p.category)}</span>
        <h2>${esc(p.title)}</h2>
        <div class="card-meta">
            <span class="price big">${fmt(p.price)}</span>
            <span class="rating">★ ${p.rating.rate} <small>(${p.rating.count} отзывов)</small></span>
        </div>
        <p class="desc">${esc(p.description)}</p>
        <p class="label">Размер</p>
        <div class="sizes">
            ${SIZES.map((s) => `<button class="size ${s === state.size ? "on" : ""}" data-size="${s}">${s}</button>`).join("")}
        </div>
        <div class="modal-actions">
            <button class="btn" data-add="${p.id}">Добавить в корзину</button>
            <button class="btn ghost ${fav ? "on" : ""}" data-fav="${p.id}">${fav ? "♥ В избранном" : "♡ В избранное"}</button>
        </div>`;
}

/* ---------- Корзина (раздел на странице) ---------- */

function cartTotal() {
    return state.cart.reduce((sum, i) => {
        const p = findProduct(i.id);
        return sum + (p ? p.price * i.qty : 0);
    }, 0);
}

function addToCart(id, size) {
    const item = state.cart.find((i) => i.id === id && i.size === size);
    if (item) item.qty++;
    else state.cart.push({ id, size, qty: 1 });
    save();
    updateCounters();
    renderCart();
    toast("Добавлено в корзину ✓");
}

function changeQty(index, delta) {
    const item = state.cart[index];
    if (!item) return;
    item.qty += delta;
    if (item.qty <= 0) state.cart.splice(index, 1);
    save();
    updateCounters();
    renderCart();
}

function removeItem(index) {
    state.cart.splice(index, 1);
    save();
    updateCounters();
    renderCart();
}

function renderCart() {
    els.cartItems.innerHTML = state.cart.length
        ? state.cart.map((i, idx) => {
            const p = findProduct(i.id);
            if (!p) return "";
            return `
                <div class="ci">
                    <img src="${esc(p.image)}" alt="">
                    <div class="ci-info">
                        <b>${esc(p.title)}</b>
                        <small>Размер ${i.size}</small>
                        <div class="qty">
                            <button data-q="${idx}" data-d="-1">−</button>
                            <span>${i.qty}</span>
                            <button data-q="${idx}" data-d="1">+</button>
                            <button class="remove" data-rm="${idx}">Удалить</button>
                        </div>
                    </div>
                    <div class="ci-price">${fmt(p.price * i.qty)}</div>
                </div>`;
        }).join("")
        : `<div class="empty">
               <p>Корзина пока пуста</p>
               <a href="#catalog" class="link">Перейти к товарам</a>
           </div>`;
    els.cartTotal.textContent = fmt(cartTotal());
    els.checkout.disabled = !state.cart.length;
}

/* ---------- Оплата и доставка ---------- */

let timers = [];
let payStage = "idle";

const later = (ms, fn) => timers.push(setTimeout(fn, ms));
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

function setPayStage(stage) {
    payStage = stage;
    els.phone.dataset.stage = stage;
}

function openPayment() {
    if (!state.cart.length) return toast("Корзина пуста");
    clearTimers();
    els.payAmount.textContent = fmt(cartTotal());
    els.delivery.hidden = true;
    els.road.classList.remove("run");
    els.payDone.hidden = true;
    setPayStage("idle");
    els.pay.hidden = false;
    document.body.classList.add("no-scroll");
}

function closePayment() {
    clearTimers();
    els.pay.hidden = true;
    document.body.classList.remove("no-scroll");
}

function pressVolume() {
    if (els.pay.hidden || payStage !== "idle") return;
    setPayStage("processing");
    later(1600, () => {
        setPayStage("paid");
        later(1200, startDelivery);
    });
}

function startDelivery() {
    els.delivery.hidden = false;
    const steps = [
        ["Заказ оплачен", "Товар упаковывается"],
        ["Курьер в пути", "Машина уже едет к вам"],
        ["Доставлено ✓", "Спасибо за покупку!"],
    ];
    steps.forEach(([title, status], i) => {
        later(i * 1600, () => {
            els.deliveryTitle.textContent = title;
            els.deliveryStatus.textContent = status;
        });
    });
    later(40, () => els.road.classList.add("run"));
    later(4900, () => { els.payDone.hidden = false; });
}

function finishOrder() {
    state.cart = [];
    save();
    updateCounters();
    renderCart();
    closePayment();
    toast("Заказ оформлен 🎉 (демо)");
}

/* ---------- Загрузка данных ---------- */

async function loadProducts() {
    try {
        const res = await fetch(API_URL);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        state.products = await res.json();
        els.loader.hidden = true;
        renderCategories();
        renderGrid();
        renderCart();
    } catch (err) {
        els.loader.hidden = true;
        els.status.textContent = "Не удалось загрузить товары. Проверьте соединение и обновите страницу.";
        console.error(err);
    }
}

/* ---------- События ---------- */

els.cats.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    state.category = btn.dataset.cat;
    renderCategories();
    renderGrid();
});

els.search.addEventListener("input", (e) => { state.search = e.target.value; renderGrid(); });
els.sort.addEventListener("change", (e) => { state.sort = e.target.value; renderGrid(); });
els.min.addEventListener("input", (e) => { state.min = e.target.value === "" ? null : Number(e.target.value); renderGrid(); });
els.max.addEventListener("input", (e) => { state.max = e.target.value === "" ? null : Number(e.target.value); renderGrid(); });
els.onlyFav.addEventListener("change", (e) => { state.onlyFav = e.target.checked; renderGrid(); });
els.favToggle.addEventListener("click", () => {
    els.onlyFav.checked = !els.onlyFav.checked;
    state.onlyFav = els.onlyFav.checked;
    renderGrid();
});

els.grid.addEventListener("click", (e) => {
    const fav = e.target.closest("[data-fav]");
    if (fav) { e.stopPropagation(); toggleFav(Number(fav.dataset.fav)); return; }
    const card = e.target.closest(".card");
    if (card) openProduct(Number(card.dataset.id));
});

els.modalInfo.addEventListener("click", (e) => {
    const size = e.target.closest("[data-size]");
    const add = e.target.closest("[data-add]");
    const fav = e.target.closest("[data-fav]");
    if (size) { state.size = size.dataset.size; renderModalInfo(); }
    if (add) addToCart(Number(add.dataset.add), state.size);
    if (fav) toggleFav(Number(fav.dataset.fav));
});

els.spin.addEventListener("click", () => {
    if (!controls) return;
    controls.autoRotate = !controls.autoRotate;
    els.spin.textContent = controls.autoRotate ? "⟳ Автоповорот" : "⏸ Пауза";
});

els.modalClose.addEventListener("click", closeModal);
els.modal.addEventListener("click", (e) => { if (e.target === els.modal) closeModal(); });

els.cartOpen.addEventListener("click", () => {
    els.cartSection.scrollIntoView({ behavior: "smooth" });
});

els.cartItems.addEventListener("click", (e) => {
    const q = e.target.closest("[data-q]");
    const rm = e.target.closest("[data-rm]");
    if (q) changeQty(Number(q.dataset.q), Number(q.dataset.d));
    if (rm) removeItem(Number(rm.dataset.rm));
});

els.checkout.addEventListener("click", openPayment);
els.payClose.addEventListener("click", closePayment);
els.volBtn.addEventListener("click", pressVolume);
els.payDone.addEventListener("click", finishOrder);

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        if (!els.pay.hidden) closePayment();
        else if (!els.modal.hidden) closeModal();
    }
    if (e.key === "ArrowUp" && !els.pay.hidden) pressVolume();
});

renderCart();
updateCounters();
loadProducts();

/* ---------- Красивый выпадающий список ---------- */
{
    const select = els.sort;
    const box = document.createElement("div");
    box.className = "dd";
    box.innerHTML = `<button type="button" class="dd-btn" aria-expanded="false"><span></span><i></i></button><div class="dd-list" hidden></div>`;
    select.after(box);
    select.hidden = true;
    const [btn, list] = box.children;
    const open = (v) => { list.hidden = !v; btn.setAttribute("aria-expanded", v); };
    const sync = () => {
        btn.firstChild.textContent = select.selectedOptions[0].text;
        [...list.children].forEach((o) => o.classList.toggle("on", o.dataset.v === select.value));
    };
    [...select.options].forEach((o) => {
        const item = document.createElement("button");
        item.type = "button";
        item.dataset.v = o.value;
        item.textContent = o.text;
        item.onclick = () => {
            select.value = o.value;
            select.dispatchEvent(new Event("input", { bubbles: true }));
            select.dispatchEvent(new Event("change", { bubbles: true }));
            sync();
            open(false);
        };
        list.append(item);
    });
    btn.onclick = () => open(list.hidden);
    document.addEventListener("click", (e) => { if (!box.contains(e.target)) open(false); });
    box.addEventListener("keydown", (e) => { if (e.key === "Escape") { e.stopPropagation(); open(false); btn.focus(); } });
    sync();
}

/* ---------- Карточки наклоняются за курсором ---------- */
els.grid.addEventListener("pointermove", (e) => {
    const view = e.target.closest(".card")?.querySelector(".card-img");
    if (!view) return;
    const b = view.getBoundingClientRect();
    view.style.transform = `perspective(600px) rotateY(${((e.clientX - b.left) / b.width - 0.5) * 22}deg) rotateX(${(0.5 - (e.clientY - b.top) / b.height) * 16}deg)`;
});
els.grid.addEventListener("pointerout", (e) => {
    const card = e.target.closest(".card");
    if (card && !card.contains(e.relatedTarget)) card.querySelector(".card-img").style.transform = "";
});
