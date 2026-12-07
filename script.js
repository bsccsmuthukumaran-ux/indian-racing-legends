
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// =====================================
// GAME VARIABLES
// =====================================

const loader = new GLTFLoader();

let selectedCar = null;
let savedColor = localStorage.getItem("racingCarColor") || "#e32636";
let previewColor = savedColor;

let garageScene, garageCamera, garageRenderer;
let garageCar = null;
let garageAnimation = null;

let scene, camera, renderer, playerCar;
let gameAnimation = null;

let currentGear = 0;
let carSpeed = 0;
let clutchOn = false;

const keys = {};

let lastTime = 0;
let roadLines = [];

// =====================================
// HTML ELEMENTS
// =====================================

const loadingScreen = document.getElementById("loadingScreen");
const lobbyScreen = document.getElementById("lobbyScreen");
const garageScreen = document.getElementById("garageScreen");
const carSelection = document.getElementById("carSelection");
const gameScreen = document.getElementById("gameScreen");
const gearPanel = document.getElementById("gearPanel");

// =====================================
// SCREEN MANAGEMENT
// =====================================

function showScreen(screen) {

    document.querySelectorAll(".screen").forEach(el => {
        el.style.display = "none";
    });

    if (!screen) return;

    screen.style.display =
        screen === lobbyScreen ||
        screen === carSelection ||
        screen === gameScreen
            ? "flex"
            : "block";
}

// =====================================
// LOADING SCREEN
// =====================================

let loading = 0;

if (loadingScreen && lobbyScreen) {

    loadingScreen.style.display = "flex";
    lobbyScreen.style.display = "none";

    const progress = document.getElementById("progress");
    const percentage = document.getElementById("percentage");
    const loadingText = document.getElementById("loadingText");

    const loadingTimer = setInterval(() => {

        loading += 1;

        if (progress) {
            progress.style.width = loading + "%";
        }

        if (percentage) {
            percentage.innerText = loading + "%";
        }

        if (loading >= 100) {

            clearInterval(loadingTimer);

            if (loadingText) {
                loadingText.innerText = "LOADING COMPLETE!";
            }

            setTimeout(() => {
                loadingScreen.style.display = "none";
                showScreen(lobbyScreen);
            }, 700);
        }

    }, 30);
}

// =====================================
// CAR COLOUR SYSTEM
// =====================================

function applyColor(car, color) {

    const bodyPattern =
        /body|paint|shell|chassis|exterior|carbody/i;

    const excludedPattern =
        /glass|window|windshield|wheel|tyre|tire|rubber|interior|seat|light|lamp|brake/i;

    const meshes = [];

    car.traverse(object => {
        if (object.isMesh) meshes.push(object);
    });

    let bodyMeshes = meshes.filter(object => {

        const name = object.name + " " +
            (Array.isArray(object.material)
                ? object.material.map(m => m.name).join(" ")
                : object.material.name);

        return bodyPattern.test(name) &&
            !excludedPattern.test(name);
    });

    if (bodyMeshes.length === 0) {
        bodyMeshes = meshes.filter(object => {
            return !excludedPattern.test(object.name);
        });
    }

    bodyMeshes.forEach(object => {

        if (!object.userData.originalPaintMaterials) {

            object.userData.originalPaintMaterials =
                Array.isArray(object.material)
                    ? object.material.map(m => m.clone())
                    : object.material.clone();
        }

        const original = object.userData.originalPaintMaterials;

        const materials = Array.isArray(original)
            ? original
            : [original];

        const newMaterials = materials.map(material => {

            const mat = material.clone();

            if (mat.color) {
                mat.color.set(color);
            }

            mat.metalness = 0.45;
            mat.roughness = 0.32;

            mat.needsUpdate = true;

            return mat;
        });

        object.material = Array.isArray(original)
            ? newMaterials
            : newMaterials[0];
    });
}

function getColorName(color) {

    const colors = {
        "#e32636": "red",
        "#1769e0": "blue",
        "#171717": "black",
        "#f4f4f4": "white",
        "#16a34a": "green",
        "#facc15": "yellow"
    };

    return colors[color] || "red";
}

// =====================================
// GARAGE
// =====================================

function openGarage() {

    stopGarage();

    previewColor = savedColor;

    showScreen(garageScreen);

    document.querySelectorAll(".color-btn").forEach(btn => {
        btn.classList.toggle(
            "selected",
            btn.getAttribute("aria-label")?.toLowerCase() ===
            getColorName(previewColor)
        );
    });

    const message = document.getElementById("garageMessage");

    if (message) {
        message.innerText = "CHOOSE YOUR FAVOURITE COLOUR";
    }

    startGarage();
}

function closeGarage() {

    stopGarage();
    showScreen(lobbyScreen);
}

function changeCarColor(color, button) {

    previewColor = color;

    document.querySelectorAll(".color-btn").forEach(btn => {
        btn.classList.remove("selected");
    });

    if (button) {
        button.classList.add("selected");
    }

    if (garageCar) {
        applyColor(garageCar, color);
    }

    const message = document.getElementById("garageMessage");

    if (message) {
        message.innerText =
            getColorName(color).toUpperCase() + " COLOUR SELECTED!";
    }
}

function saveCarColor() {

    savedColor = previewColor;

    localStorage.setItem("racingCarColor", savedColor);

    const message = document.getElementById("garageMessage");

    if (message) {
        message.innerText = "COLOUR SAVED SUCCESSFULLY!";
    }
}

// =====================================
// GARAGE 3D PREVIEW
// =====================================

function startGarage() {

    const container = document.getElementById("garagePreview");

    if (!container) return;

    stopGarage();

    const width = container.clientWidth || 500;
    const height = container.clientHeight || 300;

    garageScene = new THREE.Scene();
    garageScene.background = new THREE.Color(0x182b43);

    garageCamera = new THREE.PerspectiveCamera(
        45,
        width / height,
        0.1,
        1000
    );

    garageCamera.position.set(5, 3, 7);
    garageCamera.lookAt(0, 0.8, 0);

    garageRenderer = new THREE.WebGLRenderer({
        antialias: true
    });

    garageRenderer.setSize(width, height);

    garageRenderer.setPixelRatio(
        Math.min(window.devicePixelRatio, 2)
    );

    container.innerHTML = "";
    container.appendChild(garageRenderer.domElement);

    garageScene.add(
        new THREE.AmbientLight(0xffffff, 2)
    );

    const light = new THREE.DirectionalLight(0xffffff, 3);
    light.position.set(5, 10, 5);
    garageScene.add(light);

    const floor = new THREE.Mesh(
        new THREE.PlaneGeometry(30, 30),
        new THREE.MeshStandardMaterial({
            color: 0x303947
        })
    );

    floor.rotation.x = -Math.PI / 2;
    garageScene.add(floor);

    loader.load(
        "./assets/models/supercar.glb",

        gltf => {

            if (!garageRenderer) return;

            garageCar = gltf.scene;

            const box = new THREE.Box3().setFromObject(garageCar);
            const size = box.getSize(new THREE.Vector3());

            const maxDimension = Math.max(
                size.x,
                size.y,
                size.z
            );

            if (maxDimension > 0) {
                garageCar.scale.setScalar(4 / maxDimension);
            }

            const newBox = new THREE.Box3().setFromObject(garageCar);

            garageCar.position.y = -newBox.min.y;
            garageCar.rotation.y = Math.PI / 4;

            garageScene.add(garageCar);

            applyColor(garageCar, previewColor);
        },

        undefined,

        error => {
            console.error("Garage model error:", error);

            const message = document.getElementById("garageMessage");

            if (message) {
                message.innerText = "CAR MODEL LOAD FAILED!";
            }
        }
    );

    function animateGarage() {

        if (!garageRenderer) return;

        garageAnimation = requestAnimationFrame(animateGarage);

        if (garageCar) {
            garageCar.rotation.y += 0.004;
        }

        garageRenderer.render(garageScene, garageCamera);
    }

    animateGarage();
}

function stopGarage() {

    if (garageAnimation !== null) {
        cancelAnimationFrame(garageAnimation);
        garageAnimation = null;
    }

    if (garageRenderer) {
        garageRenderer.dispose();
        garageRenderer = null;
    }

    garageCar = null;

    const container = document.getElementById("garagePreview");

    if (container) {
        container.innerHTML = "";
    }
}

// =====================================
// CAR SELECTION
// =====================================

function showCarSelection() {
    showScreen(carSelection);
}

function backToLobby() {
    showScreen(lobbyScreen);
}

function selectCar(name) {

    selectedCar = name;

    document.querySelectorAll(".car-card").forEach(card => {
        card.classList.remove("selected");
    });

    const cards = document.querySelectorAll(".car-card");

    const index = {
        sports: 0,
        suv: 1,
        sedan: 2,
        supercar: 3
    }[name];

    if (cards[index]) {
        cards[index].classList.add("selected");
    }

    const startButton = document.getElementById("startButton");

    if (startButton) {
        startButton.disabled = false;
    }
}

// =====================================
// GEARBOX
// =====================================

function shiftGear(gear) {

    if (gear < -1 || gear > 6) return;

    // Avoid sudden forward/reverse switching
    if (gear === -1 && carSpeed > 0.15) {
        console.log("Stop before reverse!");
        return;
    }

    if (gear >= 1 && carSpeed < -0.15) {
        console.log("Stop before forward gear!");
        return;
    }

    currentGear = gear;

    const display = document.getElementById("gearDisplay");

    if (display) {
        display.innerText =
            gear === -1 ? "R" :
            gear === 0 ? "N" : gear;
    }
}

function toggleClutch() {

    clutchOn = !clutchOn;

    const button = document.getElementById("clutchButton");

    if (button) {
        button.innerText = clutchOn ? "CLUTCH ON" : "CLUTCH OFF";
        button.classList.toggle("active", clutchOn);
    }
}

// =====================================
// START GAME
// =====================================

function startYourPlay() {

    if (!selectedCar) {
        alert("Please select a car first!");
        return;
    }

    stopGarage();

    showScreen(gameScreen);

    if (gearPanel) {
        gearPanel.style.display = "block";
    }

    carSpeed = 0;
    currentGear = 0;
    clutchOn = false;

    const gearDisplay = document.getElementById("gearDisplay");
    const speedDisplay = document.getElementById("speedDisplay");
    const clutchButton = document.getElementById("clutchButton");

    if (gearDisplay) gearDisplay.innerText = "N";
    if (speedDisplay) speedDisplay.innerText = "0";

    if (clutchButton) {
        clutchButton.innerText = "CLUTCH OFF";
        clutchButton.classList.remove("active");
    }

    initGame();
}

// =====================================
// GAME WORLD
// =====================================

function initGame() {

    const container = document.getElementById("gameContainer");

    if (!container) {
        console.error("Game container missing!");
        return;
    }

    stopGameRenderer();

    container.innerHTML = "";

    playerCar = null;
    roadLines = [];

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x87ceeb);

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 450;

    camera = new THREE.PerspectiveCamera(
        60,
        width / height,
        0.1,
        2000
    );

    camera.position.set(0, 5, 9);

    renderer = new THREE.WebGLRenderer({
        antialias: true
    });

    renderer.setSize(width, height);

    renderer.setPixelRatio(
        Math.min(window.devicePixelRatio, 2)
    );

    container.appendChild(renderer.domElement);

    scene.add(
        new THREE.AmbientLight(0xffffff, 2)
    );

    const sunlight = new THREE.DirectionalLight(0xffffff, 3);
    sunlight.position.set(5, 10, 5);
    scene.add(sunlight);

    // Ground
    const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(200, 100000),
        new THREE.MeshStandardMaterial({
            color: 0x228833
        })
    );

    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.1, -49990);
    scene.add(ground);

    // Road
    const road = new THREE.Mesh(
        new THREE.PlaneGeometry(12, 100000),
        new THREE.MeshStandardMaterial({
            color: 0x303030
        })
    );

    road.rotation.x = -Math.PI / 2;
    road.position.set(0, 0, -49990);
    scene.add(road);

    // Road markings
    for (let i = 0; i < 200; i++) {

        const line = new THREE.Mesh(
            new THREE.BoxGeometry(0.15, 0.025, 4),
            new THREE.MeshBasicMaterial({
                color: 0xffffff
            })
        );

        line.position.set(0, 0.025, -i * 10);

        scene.add(line);
        roadLines.push(line);
    }

    // Load car
    loader.load(
        "./assets/models/supercar.glb",

        gltf => {

            if (!renderer || !scene) return;

            playerCar = gltf.scene;

            const box = new THREE.Box3().setFromObject(playerCar);
            const size = box.getSize(new THREE.Vector3());

            const maxDimension = Math.max(
                size.x,
                size.y,
                size.z
            );

            if (maxDimension > 0) {
                playerCar.scale.setScalar(3.5 / maxDimension);
            }

            const newBox = new THREE.Box3().setFromObject(playerCar);

            playerCar.position.set(
                -(newBox.min.x + newBox.max.x) / 2,
                -newBox.min.y,
                0
            );

            playerCar.rotation.y = Math.PI;

            scene.add(playerCar);

            applyColor(playerCar, savedColor);

            console.log("GAME CAR LOADED");
        },

        undefined,

        error => {
            console.error("Car loading error:", error);
            alert("Car model failed to load. Check GLB file path.");
        }
    );

    lastTime = performance.now();
    animateGame();
}

// =====================================
// CLEAN GAME RENDERER
// =====================================

function stopGameRenderer() {

    if (gameAnimation !== null) {
        cancelAnimationFrame(gameAnimation);
        gameAnimation = null;
    }

    if (renderer) {
        renderer.dispose();
        renderer = null;
    }
}

// =====================================
// CAR MOVEMENT
// =====================================

function animateGame() {

    gameAnimation = requestAnimationFrame(animateGame);

    if (!renderer || !scene || !camera) return;

    const now = performance.now();

    const delta = Math.min((now - lastTime) / 1000, 0.05);

    lastTime = now;

    if (playerCar) {

        const frameScale = delta * 60;

        const gearSpeeds = {
            "-1": 0.12,
            "0": 0,
            "1": 0.25,
            "2": 0.40,
            "3": 0.60,
            "4": 0.80,
            "5": 1.00,
            "6": 1.30
        };

        const maxSpeed = gearSpeeds[currentGear] ?? 0;

        // Acceleration
        if (
            (keys.w || keys.arrowup) &&
            !clutchOn &&
            currentGear !== 0
        ) {

            if (currentGear === -1) {
                carSpeed = Math.max(
                    carSpeed - 0.008 * frameScale,
                    -maxSpeed
                );
            } else {
                carSpeed = Math.min(
                    carSpeed + 0.008 * frameScale,
                    maxSpeed
                );
            }

        } else {
            carSpeed *= Math.pow(0.995, frameScale);
        }

        // Brake
        if (keys.s || keys.arrowdown || keys.control) {
            carSpeed *= Math.pow(0.94, frameScale);
        }

        // Clutch
        if (clutchOn) {
            carSpeed *= Math.pow(0.97, frameScale);
        }

        // Steering
        if (keys.a || keys.arrowleft) {
            playerCar.rotation.y += 0.025 * frameScale;
        }

        if (keys.d || keys.arrowright) {
            playerCar.rotation.y -= 0.025 * frameScale;
        }

        // Movement
        playerCar.position.x +=
            Math.sin(playerCar.rotation.y) * carSpeed * frameScale;

        playerCar.position.z +=
            Math.cos(playerCar.rotation.y) * carSpeed * frameScale;

        // Road boundaries
        playerCar.position.x = THREE.MathUtils.clamp(
            playerCar.position.x,
            -5,
            5
        );

        // Recycle road markings
        for (const line of roadLines) {

            if (line.position.z > playerCar.position.z + 10) {
                line.position.z -= 2000;
            }
        }

        // Camera follow
        camera.position.x = THREE.MathUtils.lerp(
            camera.position.x,
            playerCar.position.x,
            0.12
        );

        camera.position.z = THREE.MathUtils.lerp(
            camera.position.z,
            playerCar.position.z + 9,
            0.12
        );

        camera.lookAt(
            playerCar.position.x,
            playerCar.position.y + 1,
            playerCar.position.z
        );

        // Speed display
        const speedDisplay = document.getElementById("speedDisplay");

        if (speedDisplay) {
            speedDisplay.innerText = Math.round(Math.abs(carSpeed) * 100);
        }
    }

    renderer.render(scene, camera);
}

// =====================================
// KEYBOARD CONTROLS
// =====================================

window.addEventListener("keydown", event => {

    if (event.ctrlKey || event.altKey || event.metaKey) return;

    const key = event.key.toLowerCase();

    keys[key] = true;

    if (key.startsWith("arrow") || key === " ") {
        event.preventDefault();
    }

    if ("123456".includes(key) && key.length === 1) {
        shiftGear(Number(key));
    }

    if (key === "r") shiftGear(-1);
    if (key === "n") shiftGear(0);

    if (key === "c" && !event.repeat) {
        toggleClutch();
    }
});

window.addEventListener("keyup", event => {
    keys[event.key.toLowerCase()] = false;
});

window.addEventListener("blur", () => {
    Object.keys(keys).forEach(key => {
        keys[key] = false;
    });
});

// =====================================
// MOBILE TOUCH CONTROLS
// =====================================

function connectButton(id, key) {

    const button = document.getElementById(id);

    if (!button) return;

    button.addEventListener("pointerdown", event => {
        event.preventDefault();
        keys[key] = true;
    });

    const release = () => {
        keys[key] = false;
    };

    ["pointerup", "pointerleave", "pointercancel"].forEach(name => {
        button.addEventListener(name, release);
    });
}

connectButton("leftButton", "a");
connectButton("rightButton", "d");
connectButton("accelerateButton", "w");
connectButton("brakeButton", "s");

// =====================================
// EXIT GAME
// =====================================

function exitGame() {

    stopGameRenderer();

    Object.keys(keys).forEach(key => {
        keys[key] = false;
    });

    carSpeed = 0;
    currentGear = 0;
    clutchOn = false;
    playerCar = null;
    roadLines = [];

    const container = document.getElementById("gameContainer");

    if (container) {
        container.innerHTML = "";
    }

    if (gearPanel) {
        gearPanel.style.display = "none";
    }

    const gearDisplay = document.getElementById("gearDisplay");
    const speedDisplay = document.getElementById("speedDisplay");
    const clutchButton = document.getElementById("clutchButton");

    if (gearDisplay) gearDisplay.innerText = "N";
    if (speedDisplay) speedDisplay.innerText = "0";

    if (clutchButton) {
        clutchButton.innerText = "CLUTCH OFF";
        clutchButton.classList.remove("active");
    }

    showScreen(lobbyScreen);

    console.log("GAME EXITED SUCCESSFULLY");
}

// =====================================
// WINDOW RESIZE
// =====================================

window.addEventListener("resize", () => {

    if (renderer && camera) {

        const container = document.getElementById("gameContainer");

        if (container && container.clientWidth && container.clientHeight) {

            camera.aspect =
                container.clientWidth / container.clientHeight;

            camera.updateProjectionMatrix();

            renderer.setSize(
                container.clientWidth,
                container.clientHeight
            );
        }
    }

    if (garageRenderer && garageCamera) {

        const container = document.getElementById("garagePreview");

        if (container && container.clientWidth && container.clientHeight) {

            garageCamera.aspect =
                container.clientWidth / container.clientHeight;

            garageCamera.updateProjectionMatrix();

            garageRenderer.setSize(
                container.clientWidth,
                container.clientHeight
            );
        }
    }
});

// =====================================
// INITIAL COLOUR BUTTON
// =====================================

document.querySelectorAll(".color-btn").forEach(button => {

    button.classList.toggle(
        "selected",
        button.getAttribute("aria-label")?.toLowerCase() ===
        getColorName(savedColor)
    );
});

// =====================================
// HTML CONNECTIONS
// =====================================

window.openGarage = openGarage;
window.closeGarage = closeGarage;

window.changeCarColor = changeCarColor;
window.saveCarColor = saveCarColor;

window.showCarSelection = showCarSelection;
window.backToLobby = backToLobby;
window.selectCar = selectCar;

window.startYourPlay = startYourPlay;
window.shiftGear = shiftGear;
window.toggleClutch = toggleClutch;

window.exitGame = exitGame;
