// ===================================
// TRAVEL ALARM
// GPS + Destination Search + Map Selection
// ===================================

let map;
let userMarker = null;
let destinationMarker = null;
let routeLayer = null;

let userCoords = null;
let destinationCoords = null;

let watchId = null;
let journeyActive = false;
let selectingDestination = false;
let alarmTriggered = false;

let alarmDistance = 5;
let lastRouteUpdate = 0;
let routeRequestRunning = false;
let audioContext = null;


// ===================================
// INITIALIZE MAP
// ===================================

map = L.map("map").setView([14.6819, 77.6006], 8);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);


// ===================================
// MAP CLICK - SELECT DESTINATION
// ===================================

map.on("click", function (event) {

    if (!selectingDestination) {
        return;
    }

    destinationCoords = [
        event.latlng.lat,
        event.latlng.lng
    ];

    setDestinationMarker(destinationCoords);

    document.getElementById("destination").value =
        `${event.latlng.lat.toFixed(5)}, ${event.latlng.lng.toFixed(5)}`;

    document.getElementById("destinationName").textContent =
        "Map selected destination";

    document.getElementById("selectionStatus").textContent =
        "Destination selected on map.";

    document.getElementById("status").textContent =
        "Destination ready";

    selectingDestination = false;

    document.getElementById("mapInstructions").textContent =
        "Destination selected successfully.";

});


// ===================================
// DISTANCE CALCULATION
// ===================================

function calculateDistance(point1, point2) {
    return map.distance(point1, point2) / 1000;
}


// ===================================
// UPDATE USER LOCATION MARKER
// ===================================

function updateUserMarker(coords) {

    if (userMarker) {

        userMarker.setLatLng(coords);

    } else {

        userMarker = L.marker(coords)
            .addTo(map)
            .bindPopup("Your Current Location");

        map.setView(coords, 14);
    }
}


// ===================================
// SET DESTINATION MARKER
// ===================================

function setDestinationMarker(coords) {

    if (destinationMarker) {

        destinationMarker.setLatLng(coords);

    } else {

        destinationMarker = L.marker(coords)
            .addTo(map)
            .bindPopup("Your Destination");
    }

    if (userCoords) {

        map.fitBounds(
            L.latLngBounds([userCoords, coords]),
            { padding: [40, 40] }
        );

    } else {

        map.setView(coords, 14);
    }
}


// ===================================
// GPS LOCATION
// ===================================

function handleLocation(position) {

    userCoords = [
        position.coords.latitude,
        position.coords.longitude
    ];

    updateUserMarker(userCoords);

    document.getElementById("currentLocation").value =
        "GPS Accuracy: " +
        Math.round(position.coords.accuracy) +
        " metres";

    if (journeyActive) {

        const now = Date.now();

        if (now - lastRouteUpdate >= 20000) {

            lastRouteUpdate = now;

            calculateRoadDistance();
        }
    }
}


function handleLocationError(error) {

    console.error("GPS Error:", error);

    document.getElementById("status").textContent =
        "GPS error: " + error.message;
}


// ===================================
// DETECT MY LOCATION BUTTON
// ===================================

document.getElementById("locationBtn").addEventListener("click", function () {

    if (!navigator.geolocation) {

        alert("GPS is not supported by your browser.");
        return;
    }

    document.getElementById("status").textContent =
        "Detecting your location...";

    navigator.geolocation.getCurrentPosition(

        function (position) {

            handleLocation(position);

            document.getElementById("status").textContent =
                "Location detected successfully";
        },

        handleLocationError,

        {
            enableHighAccuracy: true,
            timeout: 30000,
            maximumAge: 0
        }
    );

});


// ===================================
// SEARCH DESTINATION
// ===================================

async function searchDestination(place) {

    try {

        const url =
            `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(place)}`;

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Destination search failed");
        }

        const data = await response.json();

        if (!data.length) {

            alert("Destination not found. Try another name.");

            return false;
        }

        destinationCoords = [
            Number(data[0].lat),
            Number(data[0].lon)
        ];

        document.getElementById("destination").value =
            data[0].display_name.split(",").slice(0, 2).join(",");

        document.getElementById("destinationName").textContent =
            data[0].display_name.split(",").slice(0, 2).join(",");

        setDestinationMarker(destinationCoords);

        document.getElementById("selectionStatus").textContent =
            "Destination found successfully.";

        selectingDestination = false;

        return true;

    } catch (error) {

        console.error(error);

        alert("Unable to search destination. Check your internet connection.");

        return false;
    }
}


// ===================================
// SEARCH DESTINATION BUTTON
// ===================================

document.getElementById("searchDestinationBtn").addEventListener("click", async function () {

    const place = document.getElementById("destination").value.trim();

    if (!place) {

        alert("Please enter a destination.");
        return;
    }

    document.getElementById("status").textContent =
        "Searching destination...";

    await searchDestination(place);

});


// ===================================
// SELECT DESTINATION ON MAP BUTTON
// ===================================

document.getElementById("selectDestinationBtn").addEventListener("click", function () {

    selectingDestination = true;

    document.getElementById("selectionStatus").textContent =
        "Tap anywhere on the map to select your destination.";

    document.getElementById("mapInstructions").textContent =
        "Tap the map to choose your destination.";

    document.getElementById("status").textContent =
        "Waiting for map selection";

    map.getContainer().style.cursor = "crosshair";

});


// ===================================
// CALCULATE ROAD DISTANCE
// ===================================

async function calculateRoadDistance() {

    if (!userCoords || !destinationCoords) {
        return false;
    }

    if (routeRequestRunning) {
        return false;
    }

    routeRequestRunning = true;

    const start =
        `${userCoords[1]},${userCoords[0]}`;

    const end =
        `${destinationCoords[1]},${destinationCoords[0]}`;

    const url =
        `https://router.project-osrm.org/route/v1/driving/${start};${end}?overview=full&geometries=geojson`;

    try {

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Route service unavailable");
        }

        const data = await response.json();

        if (!data.routes || !data.routes.length) {
            throw new Error("No route found");
        }

        const route = data.routes[0];

        const distanceKm = route.distance / 1000;

        document.getElementById("remainingDistance").textContent =
            distanceKm.toFixed(2) + " KM";

        if (routeLayer) {
            map.removeLayer(routeLayer);
        }

        routeLayer = L.geoJSON(route.geometry, {

            style: {
                color: "#2563eb",
                weight: 5,
                opacity: 0.8
            }

        }).addTo(map);

        checkAlarm(distanceKm);

        return true;

    } catch (error) {

        console.error("Route error:", error);

        document.getElementById("status").textContent =
            "Unable to calculate route. Please try again.";

        return false;

    } finally {

        routeRequestRunning = false;
    }
}


// ===================================
// PLAY ALARM SOUND
// ===================================

function playAlarm() {

    try {

        if (!audioContext) {

            audioContext = new (
                window.AudioContext ||
                window.webkitAudioContext
            )();
        }

        if (audioContext.state === "suspended") {
            audioContext.resume();
        }

        const oscillator = audioContext.createOscillator();

        const gain = audioContext.createGain();

        oscillator.connect(gain);

        gain.connect(audioContext.destination);

        oscillator.frequency.value = 880;

        oscillator.type = "sine";

        gain.gain.setValueAtTime(
            0.5,
            audioContext.currentTime
        );

        oscillator.start();

        oscillator.stop(
            audioContext.currentTime + 1.5
        );

    } catch (error) {

        console.error("Audio error:", error);
    }
}


// ===================================
// CHECK ALARM DISTANCE
// ===================================

function checkAlarm(distanceKm) {

    if (distanceKm <= alarmDistance && !alarmTriggered) {

        alarmTriggered = true;

        document.getElementById("status").textContent =
            "Destination approaching!";

        playAlarm();

        alert(
            "TRAVEL ALARM!\nYou are approximately " +
            distanceKm.toFixed(2) +
            " KM from your destination."
        );

        stopTracking();

    } else if (journeyActive) {

        document.getElementById("status").textContent =
            "Journey tracking active";
    }
}


// ===================================
// START GPS TRACKING
// ===================================

function startTracking() {

    if (watchId !== null) {

        navigator.geolocation.clearWatch(watchId);
    }

    journeyActive = true;

    watchId = navigator.geolocation.watchPosition(

        handleLocation,

        handleLocationError,

        {
            enableHighAccuracy: true,
            maximumAge: 3000,
            timeout: 30000
        }
    );
}


// ===================================
// START JOURNEY BUTTON
// ===================================

document.getElementById("startBtn").addEventListener("click", async function () {

    if (!destinationCoords) {

        alert("Please search for or select a destination on the map.");

        return;
    }

    if (!navigator.geolocation) {

        alert("GPS is not supported by your browser.");

        return;
    }

    stopTracking();

    alarmDistance =
        Number(document.getElementById("alarmDistance").value);

    alarmTriggered = false;

    lastRouteUpdate = 0;

    document.getElementById("status").textContent =
        "Getting your GPS location...";

    navigator.geolocation.getCurrentPosition(

        async function (position) {

            handleLocation(position);

            await calculateRoadDistance();

            if (!alarmTriggered) {

                startTracking();

                document.getElementById("status").textContent =
                    "Journey tracking active";
            }
        },

        handleLocationError,

        {
            enableHighAccuracy: true,
            timeout: 30000,
            maximumAge: 0
        }
    );

});


// ===================================
// STOP JOURNEY
// ===================================

function stopTracking() {

    journeyActive = false;

    if (watchId !== null) {

        navigator.geolocation.clearWatch(watchId);

        watchId = null;
    }
}


document.getElementById("stopBtn").addEventListener("click", function () {

    stopTracking();

    document.getElementById("status").textContent =
        "Journey stopped";

});