// Import Capacitor plugins
import { App } from '@capacitor/app';
import { Geolocation } from '@capacitor/geolocation';

let contacts = JSON.parse(localStorage.getItem('sos_contacts') || '[]');
let watchId = null;
let lastShakeTime = 0;

// ============ SHAKE DETECTION SETTINGS ============
const SHAKE_SETTINGS = {
    sensitivity: 25,
    cooldown: 5000,
    requiredShakes: 4,
    shakeTimeout: 2000
};

let shakeCount = 0;
let shakeTimer = null;

// ============ CAPACITOR APP INIT ============
document.addEventListener('DOMContentLoaded', async function() {
    await initializeApp();
});

async function initializeApp() {
    // Check session
    if (!checkSession()) return;
    
    // Request location permissions
    await requestPermissions();
    
    // Start location tracking
    startLocationTracking();
    
    // Render contacts
    renderContacts();
    
    // SAFE event listener setup
    const sosBtn = document.getElementById("sosBtn");
    if (sosBtn) {
        sosBtn.onclick = sendSOS;
    }
    
    const contactInput = document.getElementById("contactInput");
    if (contactInput) {
        contactInput.addEventListener("keypress", function(e) {
            if (e.key === "Enter") {
                addContact();
            }
        });
    }
    
    // Initialize shake detection
    initShakeDetection();
    
    // Handle app back button
    if (App && App.addListener) {
        App.addListener('backButton', ({ canGoBack }) => {
            if (!canGoBack) {
                App.exitApp();
            } else {
                window.history.back();
            }
        });
    }
}

// ============ SAFE SHAKE DETECTION ============
function initShakeDetection() {
    if (!window.DeviceMotionEvent) {
        console.log('Device motion not supported');
        const shakeInfo = document.querySelector('.shake-info');
        if (shakeInfo) {
            shakeInfo.innerHTML = '<small style="color: red;">Shake detection not supported</small>';
        }
        return;
    }

    window.addEventListener('devicemotion', handleDeviceMotion);
    
    const shakeInfo = document.querySelector('.shake-info');
    if (shakeInfo) {
        shakeInfo.innerHTML = `<small>Sensitivity: High | Auto-send: Enabled</small>`;
    }
}

function handleDeviceMotion(event) {
    if (!event || !event.accelerationIncludingGravity) return;

    const acceleration = event.accelerationIncludingGravity;
    const x = acceleration.x || 0;
    const y = acceleration.y || 0;
    const z = acceleration.z || 0;
    
    const force = Math.sqrt(x * x + y * y + z * z);
    const movementForce = Math.abs(force - 9.8);
    
    if (movementForce > (SHAKE_SETTINGS.sensitivity / 10)) {
        handleShakeDetection();
    }
}

function handleShakeDetection() {
    const currentTime = new Date().getTime();
    
    if (currentTime - lastShakeTime < SHAKE_SETTINGS.cooldown) {
        return;
    }

    shakeCount++;
    
    if (shakeTimer) {
        clearTimeout(shakeTimer);
    }
    
    shakeTimer = setTimeout(() => {
        shakeCount = 0;
    }, SHAKE_SETTINGS.shakeTimeout);

    updateShakeUI(shakeCount);

    if (shakeCount >= SHAKE_SETTINGS.requiredShakes) {
        triggerAutoSOS();
    }
}

function updateShakeUI(count) {
    let shakeIndicator = document.getElementById('shakeIndicator');
    if (!shakeIndicator) {
        const card = document.querySelector('.card:last-child');
        if (!card) return;
        
        shakeIndicator = document.createElement('div');
        shakeIndicator.id = 'shakeIndicator';
        shakeIndicator.style.cssText = `
            background: #ffeb3b;
            padding: 8px;
            border-radius: 5px;
            margin-top: 10px;
            text-align: center;
            font-size: 14px;
            color: #333;
        `;
        card.appendChild(shakeIndicator);
    }
    
    shakeIndicator.innerHTML = `Shakes detected: ${count}/${SHAKE_SETTINGS.requiredShakes}`;
    shakeIndicator.style.background = count >= SHAKE_SETTINGS.requiredShakes ? '#4CAF50' : '#ffeb3b';
    
    setTimeout(() => {
        if (shakeIndicator && shakeIndicator.parentNode) {
            shakeIndicator.style.display = 'none';
        }
    }, 3000);
}

function triggerAutoSOS() {
    const currentTime = new Date().getTime();
    
    if (currentTime - lastShakeTime < SHAKE_SETTINGS.cooldown) {
        return;
    }
    
    lastShakeTime = currentTime;
    shakeCount = 0;
    
    if (shakeTimer) {
        clearTimeout(shakeTimer);
        shakeTimer = null;
    }
    
    showShakeAlert();
    
    setTimeout(() => {
        sendSOS();
    }, 500);
}

function showShakeAlert() {
    const alertDiv = document.createElement('div');
    alertDiv.style.cssText = `
        position: fixed;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        background: rgba(255, 0, 0, 0.9);
        color: white;
        padding: 20px;
        border-radius: 10px;
        z-index: 1000;
        text-align: center;
        font-size: 18px;
        font-weight: bold;
    `;
    alertDiv.innerHTML = '🚨 SHAKE DETECTED!<br>Sending SOS...';
    
    document.body.appendChild(alertDiv);
    
    setTimeout(() => {
        if (alertDiv.parentNode) {
            document.body.removeChild(alertDiv);
        }
    }, 2000);
}

// ============ SAFE SOS FUNCTIONALITY ============
async function sendSOS(){
    if (!checkSession()) return;
    
    let loc = {lat: 0, lon: 0};
    try {
        const savedLoc = localStorage.getItem("last_location");
        if (savedLoc) {
            loc = JSON.parse(savedLoc);
        }
    } catch (e) {
        console.error('Error reading location:', e);
    }
    
    let message = `🚨 EMERGENCY SOS! I need immediate help! My location: https://maps.google.com/?q=${loc.lat},${loc.lon}`;

    if (!contacts || contacts.length === 0) {
        alert("No emergency contacts added!");
        return;
    }

    showSendingNotification(contacts.length);
    
    // Send SMS to all contacts
    for (let contact of contacts) {
        if (contact) {
            const phoneNumber = contact.replace(/\D/g, '');
            if (phoneNumber && phoneNumber.length >= 10) {
                window.open(`sms:${phoneNumber}?body=${encodeURIComponent(message)}`, '_blank');
                // Small delay between sends
                await new Promise(resolve => setTimeout(resolve, 500));
            }
        }
    }
    
    localStorage.setItem('last_sos_sent', new Date().getTime());
}

function showSendingNotification(contactCount) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #2196F3;
        color: white;
        padding: 15px;
        border-radius: 5px;
        z-index: 1000;
        box-shadow: 0 2px 10px rgba(0,0,0,0.3);
    `;
    notification.innerHTML = `📤 Sending SOS to ${contactCount} contacts...`;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentNode) {
            document.body.removeChild(notification);
        }
    }, 3000);
}

// ============ SAFE LOCATION ============
async function startLocationTracking() {
    try {
        if (!Geolocation) {
            document.getElementById('loc').innerText = 'Location not available';
            return;
        }
        
        const position = await Geolocation.getCurrentPosition({
            enableHighAccuracy: true,
            timeout: 10000
        });
        
        updateLocationUI(position);
        
    } catch (error) {
        console.error('Error getting location:', error);
        const locElement = document.getElementById('loc');
        if (locElement) {
            locElement.innerText = 'Location access denied';
        }
    }
}

function updateLocationUI(position) {
    if (!position || !position.coords) return;
    
    let lat = position.coords.latitude;
    let lon = position.coords.longitude;

    const locElement = document.getElementById('loc');
    const mapElement = document.getElementById('map');
    
    if (locElement) {
        locElement.innerText = `Latitude: ${lat.toFixed(6)}, Longitude: ${lon.toFixed(6)}`;
    }
    
    if (mapElement) {
        mapElement.src = `https://maps.google.com/maps?q=${lat},${lon}&z=15&output=embed`;
    }

    localStorage.setItem("last_location", JSON.stringify({lat, lon}));
}

// ============ SAFE SESSION MANAGEMENT ============
function checkSession() {
    try {
        const currentUser = localStorage.getItem('current_user');
        if (!currentUser) {
            window.location.href = "login.html";
            return false;
        }
        
        const userData = JSON.parse(currentUser);
        const sessionDuration = 30 * 24 * 60 * 60 * 1000;
        const currentTime = new Date().getTime();
        
        if (currentTime - userData.loginTime > sessionDuration) {
            logout();
            return false;
        }
        
        return true;
    } catch (e) {
        window.location.href = "login.html";
        return false;
    }
}

// ============ SAFE CONTACT MANAGEMENT ============
function renderContacts(){
    const list = document.getElementById("contactList");
    if (!list) return;
    
    list.innerHTML = "";
    
    if (!contacts || contacts.length === 0) {
        list.innerHTML = '<li style="text-align: center; color: #666; padding: 20px;">No emergency contacts</li>';
        return;
    }
    
    contacts.forEach((c,i)=>{
        if (c) {
            list.innerHTML += `
                <li>
                    <span style="flex: 1;">${c}</span>
                    <button onclick="delContact(${i})" style="background: #ff4444; color: white; border: none; padding: 8px 12px; border-radius: 4px; cursor: pointer;">
                        Remove
                    </button>
                </li>`;
        }
    });
}

function addContact(){
    const contactInput = document.getElementById("contactInput");
    if (!contactInput) return;
    
    let val = contactInput.value.trim();
    if(val){
        if(!contacts) contacts = [];
        
        if(contacts.includes(val)) {
            alert("Contact already exists!");
            return;
        }
        
        contacts.push(val);
        localStorage.setItem('sos_contacts', JSON.stringify(contacts));
        renderContacts();
        contactInput.value = "";
    }
}

function delContact(i){
    if(confirm("Remove this contact?")) {
        if(contacts && contacts[i]) {
            contacts.splice(i,1);
            localStorage.setItem('sos_contacts', JSON.stringify(contacts));
            renderContacts();
        }
    }
}

// ============ SAFE PERMISSIONS ============
async function requestPermissions() {
    try {
        if (Geolocation && Geolocation.requestPermissions) {
            await Geolocation.requestPermissions();
        }
    } catch (error) {
        console.error('Permission error:', error);
    }
}

// ============ SAFE LOGOUT ============
function logout() {
    if(confirm("Logout?")) {
        if (watchId && Geolocation && Geolocation.clearWatch) {
            Geolocation.clearWatch({ id: watchId });
        }
        
        window.removeEventListener('devicemotion', handleDeviceMotion);
        localStorage.removeItem('current_user');
        window.location.href = "login.html";
    }
}

// Make functions global safely
if (typeof window !== 'undefined') {
    window.addContact = addContact;
    window.delContact = delContact;
    window.sendSOS = sendSOS;
    window.logout = logout;
}