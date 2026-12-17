// ===================================
// TRAVEL ALARM APPLICATION
// ===================================

let map;
let userMarker;
let destinationMarker;
let routeLayer;

let watchId = null;
let destinationCoords = null;
let userCoords = null;

let alarmDistance = 5;
let alarmTriggered = false;

let lastRouteUpdate = 0;
let audioContext = null;

// ===================================
// INITIALIZE MAP
// ===================================

map = L.map("map").setView([14.6819, 77.6006], 8);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);

// ===================================
// UPDATE USER LOCATION
// ===================================

function updateUserLocation(coords) {

    if (userMarker) {
        userMarker.setLatLng(coords);
    } else {
        userMarker = L.marker(coords)
            .addTo(map)
            .bindPopup("Your Current Location");
    }

    map.setView(coords, 15);
}

// ===================================
// GPS SUCCESS HANDLER
// ===================================

function handleLocation(position) {

    userCoords = [
        position.coords.latitude,
        position.coords.longitude
    ];

    // GPS accuracy information

    console.log("Latitude:", position.coords.latitude);

    console.log("Longitude:", position.coords.longitude);

    console.log(
        "GPS Accuracy:",
        position.coords.accuracy + " meters"
    );

    document.getElementById("currentLocation").value =
        `GPS Accuracy: ${Math.round(position.coords.accuracy)} meters`;

    updateUserLocation(userCoords);

    document.getElementById("status").textContent =
        "GPS location detected";

}

// ===================================
// GPS ERROR HANDLER
// ===================================

function handleLocationError(error) {

    console.error("GPS Error:", error.message);

    document.getElementById("status").textContent =
        "GPS location error";

    alert(
        "Unable to detect your location.\n" +
        "Please check GPS and browser permissions."
    );
}

// ===================================
// DETECT CURRENT LOCATION
// ===================================

document.getElementById("locationBtn").addEventListener("click", () => {

    if (!navigator.geolocation) {
        alert("Your browser does not support GPS.");
        return;
    }

    document.getElementById("status").textContent =
        "Detecting location...";

    navigator.geolocation.getCurrentPosition(

        handleLocation,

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
            throw new Error("Search service unavailable");
        }

        const data = await response.json();

        if (data.length === 0) {
            alert("Destination not found!");
            return false;
        }

        destinationCoords = [
            Number(data[0].lat),
            Number(data[0].lon)
        ];

        document.getElementById("destinationName").textContent =
            data[0].display_name.split(",").slice(0, 2).join(",");

        if (destinationMarker) {

            destinationMarker.setLatLng(destinationCoords);

        } else {

            destinationMarker = L.marker(destinationCoords)
                .addTo(map)
                .bindPopup("Your Destination");

        }

        map.fitBounds(
            L.latLngBounds([userCoords, destinationCoords]),
            { padding: [40, 40] }
        );

        return true;

    } catch (error) {

        console.error(error);

        alert("Unable to search destination.");

        return false;
    }
}

// ===================================
// CALCULATE ROAD DISTANCE
// ===================================

async function calculateRoadDistance() {

    if (!userCoords || !destinationCoords) return;

    const start =
        `${userCoords[1]},${userCoords[0]}`;

    const end =
        `${destinationCoords[1]},${destinationCoords[0]}`;

    const url =
        `https://router.project-osrm.org/route/v1/driving/${start};${end}?overview=full&geometries=geojson`;

    try {

        const response = await fetch(url);

        if (!response.ok) {
            throw new Error("Routing service unavailable");
        }

        const data = await response.json();

        if (!data.routes || data.routes.length === 0) {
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

    } catch (error) {

        console.error(error);

        document.getElementById("status").textContent =
            "Unable to calculate route";

    }
}

// ===================================
// ALARM SOUND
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
// CHECK DISTANCE ALARM
// ===================================

function checkAlarm(distanceKm) {

    if (
        distanceKm <= alarmDistance &&
        !alarmTriggered
    ) {

        alarmTriggered = true;

        document.getElementById("status").textContent =
            "Destination approaching!";

        playAlarm();

        alert(
            "TRAVEL ALARM!\n" +
            "You are approximately " +
            distanceKm.toFixed(2) +
            " KM from your destination."
        );

        stopTracking();

    } else {

        document.getElementById("status").textContent =
            "Journey tracking active";

    }

}

// ===================================
// START TRACKING
// ===================================

function startTracking() {

    if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
    }

    document.getElementById("status").textContent =
        "Journey tracking active";

    watchId = navigator.geolocation.watchPosition(

        (position) => {

            userCoords = [
                position.coords.latitude,
                position.coords.longitude
            ];

            console.log(
                "Updated GPS Accuracy:",
                position.coords.accuracy,
                "meters"
            );

            updateUserLocation(userCoords);

            const now = Date.now();

            if (now - lastRouteUpdate >= 15000) {

                lastRouteUpdate = now;

                calculateRoadDistance();

            }

        },

        handleLocationError,

        {
            enableHighAccuracy: true,
            maximumAge: 5000,
            timeout: 30000
        }

    );

}

// ===================================
// START ALARM
// ===================================

document.getElementById("startBtn").addEventListener("click", async () => {

    const destination =
        document.getElementById("destination").value.trim();

    if (!destination) {
        alert("Please enter your destination.");
        return;
    }

    if (!navigator.geolocation) {
        alert("GPS is not supported.");
        return;
    }

    alarmDistance = Number(
        document.getElementById("alarmDistance").value
    );

    alarmTriggered = false;

    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (AudioContextClass && !audioContext) {
        audioContext = new AudioContextClass();
    }

    if (audioContext && audioContext.state === "suspended") {
        await audioContext.resume();
    }

    document.getElementById("status").textContent =
        "Finding destination...";

    navigator.geolocation.getCurrentPosition(

        async (position) => {

            handleLocation(position);

            const found =
                await searchDestination(destination);

            if (!found) return;

            await calculateRoadDistance();

            startTracking();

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
// STOP TRACKING
// ===================================

function stopTracking() {

    if (watchId !== null) {

        navigator.geolocation.clearWatch(watchId);

        watchId = null;

    }

}

document.getElementById("stopBtn").addEventListener("click", () => {

    stopTracking();

    document.getElementById("status").textContent =
        "Journey stopped";

});