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
let lastGoodLocation = null;
let lastGoodTime = 0;

let audioContext = null;
let routeRequestRunning = false;
let journeyActive = false;

// GPS settings
const MAX_GPS_ACCURACY = 150;
const MAX_REASONABLE_SPEED = 180; // km/h

// Initialize map
map = L.map("map").setView([14.6819, 77.6006], 8);

L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    attribution: "&copy; OpenStreetMap contributors"
}).addTo(map);


// Calculate distance between two GPS coordinates
function calculateDistance(point1, point2) {
    return map.distance(point1, point2) / 1000;
}


// Validate GPS readings
function isValidLocation(position) {

    const accuracy = position.coords.accuracy;

    const newLocation = [
        position.coords.latitude,
        position.coords.longitude
    ];

    const currentTime = Date.now();

    console.log("GPS accuracy:", accuracy, "metres");

    if (accuracy > MAX_GPS_ACCURACY) {
        console.log("Waiting for better GPS accuracy");
        return false;
    }

    if (lastGoodLocation) {

        const distance = calculateDistance(
            lastGoodLocation,
            newLocation
        );

        const timeDifference =
            (currentTime - lastGoodTime) / 1000;

        if (timeDifference > 0) {

            const speed =
                (distance / timeDifference) * 3600;

            if (speed > MAX_REASONABLE_SPEED) {

                console.log("Unrealistic GPS movement rejected");
                return false;
            }
        }
    }

    lastGoodLocation = newLocation;
    lastGoodTime = currentTime;

    return true;
}


// Update user marker
function updateUserLocation(coords) {

    if (userMarker) {

        userMarker.setLatLng(coords);

    } else {

        userMarker = L.marker(coords)
            .addTo(map)
            .bindPopup("Your Current Location");

        map.setView(coords, 15);
    }
}


// Display location
function displayLocation(position) {

    if (!isValidLocation(position)) {
        return false;
    }

    userCoords = [
        position.coords.latitude,
        position.coords.longitude
    ];

    document.getElementById("currentLocation").value =
        "GPS Accuracy: " +
        Math.round(position.coords.accuracy) +
        " metres";

    updateUserLocation(userCoords);

    return true;
}


// GPS error handling
function handleLocationError(error) {

    console.error("GPS Error:", error);

    document.getElementById("status").textContent =
        "GPS location error: " + error.message;
}


// Detect location button
document.getElementById("locationBtn").addEventListener("click", () => {

    if (!navigator.geolocation) {
        alert("GPS is not supported by your browser.");
        return;
    }

    document.getElementById("status").textContent =
        "Detecting location...";

    navigator.geolocation.getCurrentPosition(

        (position) => {

            if (displayLocation(position)) {

                document.getElementById("status").textContent =
                    "Location detected successfully";

            } else {

                document.getElementById("status").textContent =
                    "GPS accuracy is low. Try again.";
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


// Search destination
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
            alert("Destination not found.");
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


// Calculate road distance
async function calculateRoadDistance() {

    if (!userCoords || !destinationCoords) return;

    if (routeRequestRunning) return;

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

    } catch (error) {

        console.error("Route error:", error);

        document.getElementById("status").textContent =
            "Route calculation temporarily unavailable";

    } finally {

        routeRequestRunning = false;
    }
}


// Play alarm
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


// Check alarm distance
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

    } else {

        document.getElementById("status").textContent =
            "Journey tracking active";
    }
}


// Start tracking
function startTracking() {

    if (watchId !== null) {
        navigator.geolocation.clearWatch(watchId);
    }

    journeyActive = true;

    document.getElementById("status").textContent =
        "Journey tracking active";

    watchId = navigator.geolocation.watchPosition(

        async (position) => {

            if (!journeyActive) return;

            if (!displayLocation(position)) {
                return;
            }

            const now = Date.now();

            if (now - lastRouteUpdate >= 20000) {

                lastRouteUpdate = now;

                await calculateRoadDistance();
            }
        },

        handleLocationError,

        {
            enableHighAccuracy: true,
            maximumAge: 3000,
            timeout: 30000
        }
    );
}


// Start journey button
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

    stopTracking();

    alarmDistance =
        Number(document.getElementById("alarmDistance").value);

    alarmTriggered = false;

    lastGoodLocation = null;
    lastGoodTime = 0;
    lastRouteUpdate = 0;

    const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

    if (AudioContextClass && !audioContext) {
        audioContext = new AudioContextClass();
    }

    if (audioContext && audioContext.state === "suspended") {
        await audioContext.resume();
    }

    document.getElementById("status").textContent =
        "Finding your location...";

    navigator.geolocation.getCurrentPosition(

        async (position) => {

            if (!displayLocation(position)) {

                document.getElementById("status").textContent =
                    "GPS accuracy is low. Please try again.";

                return;
            }

            document.getElementById("status").textContent =
                "Searching destination...";

            const found = await searchDestination(destination);

            if (!found) return;

            await calculateRoadDistance();

            if (!alarmTriggered) {
                startTracking();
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


// Stop tracking
function stopTracking() {

    journeyActive = false;

    if (watchId !== null) {

        navigator.geolocation.clearWatch(watchId);

        watchId = null;
    }
}


// Stop journey button
document.getElementById("stopBtn").addEventListener("click", () => {

    stopTracking();

    document.getElementById("status").textContent =
        "Journey stopped";
});