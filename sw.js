// Service Worker for PWA - Offline Support
const CACHE_NAME = 'loyalty-system-v1.0.1';
const ASSETS_TO_CACHE = [
    '/',
    '/index.html',
    '/pages/dashboard.html',
    '/pages/analytics.html',
    '/pages/add-transaction.html',
    '/pages/redeem-points.html',
    '/pages/send-offers.html',
    '/pages/customers.html',
    '/pages/customer-history.html',
    '/pages/transactions.html',
    '/pages/settings.html',
    '/css/styles.css',
    '/css/analytics.css',
    '/js/app.js',
    '/js/analytics.js',
    '/manifest.json'
];

// Install Event - Cache Assets
self.addEventListener('install', (event) => {
    console.log('[Service Worker] Installing...');
    event.waitUntil(
        caches.open(CACHE_NAME)
            .then((cache) => {
                console.log('[Service Worker] Caching assets');
                return cache.addAll(ASSETS_TO_CACHE);
            })
            .then(() => self.skipWaiting())
    );
});

// Activate Event - Clean Old Caches
self.addEventListener('activate', (event) => {
    console.log('[Service Worker] Activating...');
    event.waitUntil(
        caches.keys()
            .then((cacheNames) => {
                return Promise.all(
                    cacheNames
                        .filter((name) => name !== CACHE_NAME)
                        .map((name) => caches.delete(name))
                );
            })
            .then(() => self.clients.claim())
    );
});

// Fetch Event - Serve from Cache or Network
self.addEventListener('fetch', (event) => {
    // Skip non-GET requests
    if (event.request.method !== 'GET') return;
    
    // Skip API calls (they should always go to network)
    if (event.request.url.includes('/api/')) {
        return;
    }
    
    event.respondWith(
        caches.match(event.request)
            .then((cachedResponse) => {
                // Return cached response if found
                if (cachedResponse) {
                    console.log('[Service Worker] Serving from cache:', event.request.url);
                    return cachedResponse;
                }
                
                // Otherwise fetch from network
                console.log('[Service Worker] Fetching from network:', event.request.url);
                return fetch(event.request)
                    .then((response) => {
                        // Don't cache if not a valid response
                        if (!response || response.status !== 200 || response.type !== 'basic') {
                            return response;
                        }
                        
                        // Clone the response
                        const responseToCache = response.clone();
                        
                        // Add to cache
                        caches.open(CACHE_NAME)
                            .then((cache) => {
                                cache.put(event.request, responseToCache);
                            });
                        
                        return response;
                    })
                    .catch(() => {
                        // Return offline page if available
                        return caches.match('/index.html');
                    });
            })
    );
});

// Background Sync Event (for future use with API)
self.addEventListener('sync', (event) => {
    if (event.tag === 'sync-transactions') {
        console.log('[Service Worker] Syncing transactions...');
        event.waitUntil(syncTransactions());
    }
});

// Placeholder for background sync
async function syncTransactions() {
    // TODO: Implement background sync logic
    // This will sync local transactions with backend when online
    console.log('Background sync would happen here');
    return Promise.resolve();
}

// Push Notification Event (for future use)
self.addEventListener('push', (event) => {
    const options = {
        body: event.data ? event.data.text() : 'إشعار جديد من نظام الولاء',
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-72x72.png',
        vibrate: [200, 100, 200],
        dir: 'rtl',
        lang: 'ar'
    };
    
    event.waitUntil(
        self.registration.showNotification('نظام الولاء', options)
    );
});

// Notification Click Event
self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    event.waitUntil(
        clients.openWindow('/')
    );
});

console.log('[Service Worker] Loaded successfully');