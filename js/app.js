// ============================================
// نظام إدارة الولاء - JavaScript
// ============================================

 const STORAGE_KEYS = {
     settings: 'loyalty.settings.v1',
     customers: 'loyalty.customers.v1',
     transactions: 'loyalty.transactions.v1',
     offers: 'loyalty.offers.v1'
 };

 function safeJsonParse(value, fallback) {
     try {
         if (value == null) return fallback;
         return JSON.parse(value);
     } catch {
         return fallback;
     }
 }

 function readJson(key, fallback) {
     return safeJsonParse(localStorage.getItem(key), fallback);
 }

 function writeJson(key, value) {
     localStorage.setItem(key, JSON.stringify(value));
 }

 function nowIso() {
     return new Date().toISOString();
 }

 function createId(prefix = 'id') {
     if (typeof crypto !== 'undefined' && crypto.randomUUID) {
         return `${prefix}_${crypto.randomUUID()}`;
     }
     return `${prefix}_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
 }

 function getDefaultSettings() {
     return {
         pointRate: 10,
         minPurchase: 0,
         maxPointsPerTransaction: 0,
         roundPoints: true,
         businessName: 'متجر الولاء',
         businessPhone: '0500000000',
         currency: 'SAR',
         enableNotifications: true
     };
 }

 function ensureStorageInitialized() {
     const settings = readJson(STORAGE_KEYS.settings, null);
     if (!settings) {
         writeJson(STORAGE_KEYS.settings, getDefaultSettings());
     }
     const customers = readJson(STORAGE_KEYS.customers, null);
     if (!customers) {
         writeJson(STORAGE_KEYS.customers, {});
     }
     const transactions = readJson(STORAGE_KEYS.transactions, null);
     if (!transactions) {
         writeJson(STORAGE_KEYS.transactions, []);
     }
     const offers = readJson(STORAGE_KEYS.offers, null);
     if (!offers) {
         writeJson(STORAGE_KEYS.offers, []);
     }
 }

 function getSettingsFromStorage() {
     return { ...getDefaultSettings(), ...readJson(STORAGE_KEYS.settings, {}) };
 }

 function saveSettingsToStorage(settings) {
     const current = getSettingsFromStorage();
     const merged = { ...current, ...settings };
     writeJson(STORAGE_KEYS.settings, merged);
     return merged;
 }

 function getCustomersMap() {
     return readJson(STORAGE_KEYS.customers, {});
 }

 function saveCustomersMap(map) {
     writeJson(STORAGE_KEYS.customers, map);
 }

 function getTransactionsArray() {
     return readJson(STORAGE_KEYS.transactions, []);
 }

 function saveTransactionsArray(transactions) {
     writeJson(STORAGE_KEYS.transactions, transactions);
 }

 function normalizeName(name) {
     if (typeof name !== 'string') return '';
     return name.trim();
 }

 function getOrCreateCustomer(phone, name = '') {
     const map = getCustomersMap();
     const existing = map[phone];
     if (existing) {
         const newName = normalizeName(name);
         if (newName) {
             existing.name = newName;
         }
         existing.updatedAt = nowIso();
         map[phone] = existing;
         saveCustomersMap(map);
         return existing;
     }
     const customer = {
         phone,
         name: normalizeName(name) || 'عميل جديد',
         isVip: false,
         points: 0,
         totalSpent: 0,
         totalTransactions: 0,
         lastTransactionAt: null,
         createdAt: nowIso(),
         updatedAt: nowIso()
     };

     map[phone] = customer;
     saveCustomersMap(map);
     return customer;
 }

function updateCustomer(phone, patch) {
    const map = getCustomersMap();
    const current = map[phone];
    if (!current) return null;
    const updated = { ...current, ...patch, updatedAt: nowIso() };
    map[phone] = updated;
    saveCustomersMap(map);
    return updated;
}

function recomputeCustomersFromTransactions() {
    const existingMap = getCustomersMap();
    const baseMap = {};

    Object.values(existingMap).forEach((c) => {
        if (!c || !c.phone) return;
        baseMap[c.phone] = {
            phone: c.phone,
            name: c.name || 'عميل جديد',
            isVip: Boolean(c.isVip),
            points: 0,
            totalSpent: 0,
            totalTransactions: 0,
            lastTransactionAt: null,
            createdAt: c.createdAt || nowIso(),
            updatedAt: nowIso()
        };
    });

    const activeTx = getTransactionsArray()
        .filter(t => t && t.phone && t.status !== 'canceled')
        .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt));

    activeTx.forEach((t) => {
        const phone = String(t.phone || '').trim();
        if (!isValidSaudiPhone(phone)) return;

        const current = baseMap[phone] || {
            phone,
            name: t.customerName || 'عميل جديد',
            isVip: false,
            points: 0,
            totalSpent: 0,
            totalTransactions: 0,
            lastTransactionAt: null,
            createdAt: nowIso(),
            updatedAt: nowIso()
        };

        const amount = Number(t.amount) || 0;
        const points = Number(t.points) || 0;

        const name = normalizeName(t.customerName || '') || current.name;
        current.name = name;
        current.points = (Number(current.points) || 0) + points;
        if (amount > 0) {
            current.totalSpent = (Number(current.totalSpent) || 0) + amount;
        }
        if ((t.type || 'earn') === 'earn') {
            current.totalTransactions = (Number(current.totalTransactions) || 0) + 1;
        }
        current.lastTransactionAt = t.createdAt || current.lastTransactionAt;
        current.updatedAt = nowIso();

        baseMap[phone] = current;
    });

    saveCustomersMap(baseMap);
    return baseMap;
}

// ===== فحص المصادقة =====
function checkAuth() {
    const isLoggedIn = localStorage.getItem('isLoggedIn');
    if (!isLoggedIn && !window.location.pathname.includes('index.html') && window.location.pathname !== '/') {
        window.location.href = '../index.html';
    }
}

// ===== إعداد الشريط الجانبي =====
function setupSidebar() {
    const sidebar = document.getElementById('sidebar');
    const sidebarToggle = document.getElementById('sidebarToggle');
    
    if (sidebarToggle) {
        sidebarToggle.addEventListener('click', () => {
            sidebar.classList.toggle('active');
        });
    }
    
    // إغلاق الشريط الجانبي عند النقر خارجه على الأجهزة المحمولة
    document.addEventListener('click', (e) => {
        if (window.innerWidth <= 768 && 
            !sidebar.contains(e.target) && 
            sidebar.classList.contains('active')) {
            sidebar.classList.remove('active');
        }
    });
}

// ===== إعداد تسجيل الخروج =====
function setupLogout() {
    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            logout();
        });
    }
}

function logout() {
    localStorage.removeItem('isLoggedIn');
    localStorage.removeItem('username');
    window.location.href = '../index.html';
}

// ===== عرض/إخفاء التحميل =====
function showLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) {
        overlay.style.display = 'flex';
    }
}

function hideLoading() {
    const overlay = document.getElementById('loadingOverlay');
    if (overlay) {
        overlay.style.display = 'none';
    }
}

// ===== عرض الإشعارات =====
function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    
    toast.textContent = message;
    toast.className = `toast ${type}`;
    
    // إظهار الإشعار
    setTimeout(() => {
        toast.classList.add('show');
    }, 10);
    
    // إخفاء الإشعار بعد 3 ثوان
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// ===== دوال التنسيق =====

// تنسيق الأرقام
function formatNumber(number) {
    return new Intl.NumberFormat('ar-SA').format(number);
}

// تنسيق العملة
function formatCurrency(amount) {
    return new Intl.NumberFormat('ar-SA', {
        style: 'currency',
        currency: 'SAR',
        minimumFractionDigits: 2
    }).format(amount);
}

// تنسيق التاريخ
function formatDate(dateString) {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('ar-SA', {
        year: 'numeric',
        month: 'long',
        day: 'numeric'
    }).format(date);
}

// تنسيق التاريخ والوقت
function formatDateTime(dateString) {
    const date = new Date(dateString);
    return new Intl.DateTimeFormat('ar-SA', {
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
    }).format(date);
}

// ===== دوال API (جاهزة للربط مع الخلفية) =====

/**
 * جلب بيانات لوحة التحكم
 * TODO: Replace with actual backend API call
 */
async function getDashboardData() {
    const transactions = getTransactionsArray().filter(t => t && t.status !== 'canceled');
    const customersMap = getCustomersMap();
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const todayTransactions = transactions.filter(t => new Date(t.createdAt) >= todayStart).length;
    const monthTransactions = transactions.filter(t => new Date(t.createdAt) >= monthStart).length;
    const todayPoints = transactions
        .filter(t => new Date(t.createdAt) >= todayStart)
        .reduce((sum, t) => sum + (Number.isFinite(t.points) ? t.points : 0), 0);

    const customers = Object.values(customersMap);
    const bestCustomer = customers.sort((a, b) => (b.points || 0) - (a.points || 0))[0] || null;
    const recentTransactions = [...transactions]
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
        .slice(0, 5);

    return {
        todayTransactions,
        monthTransactions,
        todayPoints,
        bestCustomer,
        recentTransactions
    };
}

/**
 * إضافة معاملة جديدة
 * TODO: Replace with actual backend API call
 * @param {Object} transactionData - بيانات المعاملة
 */
async function addTransaction(transactionData) {
    // const response = await fetch('/api/transactions', {
    //     method: 'POST',
    //     headers: {
    //         'Content-Type': 'application/json',
    //     },
    //     body: JSON.stringify(transactionData)
    // });
    // if (!response.ok) throw new Error('Failed to add transaction');
    // return await response.json();
    
    const phone = String(transactionData?.phone || '').trim();
    if (!isValidSaudiPhone(phone)) {
        throw new Error('INVALID_PHONE');
    }
    const amount = Number(transactionData?.amount);
    if (!Number.isFinite(amount) || amount < 0) {
        throw new Error('INVALID_AMOUNT');
    }
    const name = normalizeName(transactionData?.name || '');
    const notes = typeof transactionData?.notes === 'string' ? transactionData.notes.trim() : '';
    const points = calculateEarnedPoints(amount);

    const customer = getOrCreateCustomer(phone, name);
    const updatedCustomer = updateCustomer(phone, {
        name: normalizeName(name) || customer.name,
        points: (Number(customer.points) || 0) + points,
        totalSpent: (Number(customer.totalSpent) || 0) + amount,
        totalTransactions: (Number(customer.totalTransactions) || 0) + 1,
        lastTransactionAt: nowIso()
    });

    const tx = {
        id: createId('tx'),
        type: 'earn',
        createdAt: nowIso(),
        phone,
        customerName: updatedCustomer?.name || customer.name,
        amount,
        points,
        notes
    };
    const transactions = getTransactionsArray();
    transactions.push(tx);
    saveTransactionsArray(transactions);

    return { success: true, id: tx.id };
}

async function redeemPoints(data) {
    const phone = String(data?.phone || '').trim();
    if (!isValidSaudiPhone(phone)) {
        throw new Error('INVALID_PHONE');
    }
    const pointsToRedeem = Number(data?.points);
    if (!Number.isFinite(pointsToRedeem) || pointsToRedeem <= 0) {
        throw new Error('INVALID_POINTS');
    }

    const customer = await getCustomerByPhone(phone);
    if (!customer) {
        throw new Error('CUSTOMER_NOT_FOUND');
    }
    const currentPoints = Number(customer.points) || 0;
    if (pointsToRedeem > currentPoints) {
        throw new Error('INSUFFICIENT_POINTS');
    }
    const notes = typeof data?.notes === 'string' ? data.notes.trim() : '';

    const updatedCustomer = updateCustomer(phone, {
        points: currentPoints - pointsToRedeem,
        lastTransactionAt: nowIso()
    });

    const tx = {
        id: createId('tx'),
        type: 'redeem',
        createdAt: nowIso(),
        phone,
        customerName: updatedCustomer?.name || customer.name,
        amount: 0,
        points: -pointsToRedeem,
        notes
    };
    const transactions = getTransactionsArray();
    transactions.push(tx);
    saveTransactionsArray(transactions);

    return { success: true, id: tx.id, customer: updatedCustomer };
}

/**
 * جلب قائمة العملاء
 * TODO: Replace with actual backend API call
 * @param {Object} filters - فلاتر البحث والترتيب
 */
async function getCustomers(filters = {}) {
    // const queryParams = new URLSearchParams(filters);
    // const response = await fetch(`/api/customers?${queryParams}`);
    // if (!response.ok) throw new Error('Failed to fetch customers');
    // return await response.json();
    
    const map = getCustomersMap();
    const customers = Object.values(map);
    return {
        customers,
        total: customers.length
    };
}

/**
 * جلب سجل معاملات عميل
 * TODO: Replace with actual backend API call
 * @param {string} phone - رقم هاتف العميل
 */
async function getCustomerHistory(phone) {
    // const response = await fetch(`/api/customers/${phone}/history`);
    // if (!response.ok) throw new Error('Failed to fetch customer history');
    // return await response.json();
    
    const customer = await getCustomerByPhone(phone);
    const transactions = getTransactionsArray()
        .filter(t => t.phone === phone && t.status !== 'canceled')
        .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    return {
        customer,
        transactions
    };
}

/**
 * جلب بيانات عميل برقم الهاتف
 * TODO: Replace with actual backend API call
 * @param {string} phone - رقم هاتف العميل
 */
async function getCustomerByPhone(phone) {
    // const response = await fetch(`/api/customers/${phone}`);
    // if (!response.ok) throw new Error('Failed to fetch customer');
    // return await response.json();
    
    const map = getCustomersMap();
    return map[phone] || null;
}

/**
 * جلب جميع المعاملات
 * TODO: Replace with actual backend API call
 * @param {Object} filters - فلاتر البحث والترتيب
 */
async function getAllTransactions(filters = {}) {
    // const queryParams = new URLSearchParams(filters);
    // const response = await fetch(`/api/transactions?${queryParams}`);
    // if (!response.ok) throw new Error('Failed to fetch transactions');
    // return await response.json();
    
    const includeCanceled = Boolean(filters?.includeCanceled);
    const transactions = includeCanceled
        ? getTransactionsArray()
        : getTransactionsArray().filter(t => t && t.status !== 'canceled');
    return {
        transactions,
        total: transactions.length
    };
}

async function updateTransaction(transactionId, patch = {}) {
    const id = String(transactionId || '').trim();
    if (!id) throw new Error('INVALID_TRANSACTION_ID');

    const transactions = getTransactionsArray();
    const index = transactions.findIndex(t => t && t.id === id);
    if (index === -1) throw new Error('TRANSACTION_NOT_FOUND');

    const current = transactions[index];
    if (current.status === 'canceled') throw new Error('TRANSACTION_CANCELED');

    const notes = typeof patch?.notes === 'string' ? patch.notes.trim() : current.notes || '';
    const type = current.type || 'earn';

    if (type === 'earn' && patch.hasOwnProperty('amount')) {
        const amount = Number(patch.amount);
        if (!Number.isFinite(amount) || amount < 0) {
            throw new Error('INVALID_AMOUNT');
        }
        const points = calculateEarnedPoints(amount);
        transactions[index] = { ...current, amount, points, notes, updatedAt: nowIso() };
    } else {
        transactions[index] = { ...current, notes, updatedAt: nowIso() };
    }

    saveTransactionsArray(transactions);
    recomputeCustomersFromTransactions();
    return { success: true, transaction: transactions[index] };
}

async function cancelTransaction(transactionId, reason = '') {
    const id = String(transactionId || '').trim();
    if (!id) throw new Error('INVALID_TRANSACTION_ID');

    const transactions = getTransactionsArray();
    const index = transactions.findIndex(t => t && t.id === id);
    if (index === -1) throw new Error('TRANSACTION_NOT_FOUND');

    const current = transactions[index];
    if (current.status === 'canceled') {
        return { success: true, transaction: current };
    }

    transactions[index] = {
        ...current,
        status: 'canceled',
        canceledAt: nowIso(),
        cancelReason: typeof reason === 'string' ? reason.trim() : '',
        updatedAt: nowIso()
    };

    saveTransactionsArray(transactions);
    recomputeCustomersFromTransactions();
    return { success: true, transaction: transactions[index] };
}

/**
 * جلب الإعدادات
 * TODO: Replace with actual backend API call
 */
async function getSettings() {
    // const response = await fetch('/api/settings');
    // if (!response.ok) throw new Error('Failed to fetch settings');
    // return await response.json();
    
    return getSettingsFromStorage();
}

/**
 * تحديث الإعدادات
 * TODO: Replace with actual backend API call
 * @param {Object} settings - الإعدادات الجديدة
 */
async function updateSettings(settings) {
    // const response = await fetch('/api/settings', {
    //     method: 'PUT',
    //     headers: {
    //         'Content-Type': 'application/json',
    //     },
    //     body: JSON.stringify(settings)
    // });
    // if (!response.ok) throw new Error('Failed to update settings');
    // return await response.json();
    
    saveSettingsToStorage(settings);
    return { success: true };
}

/**
 * تغيير كلمة المرور
 * TODO: Replace with actual backend API call
 * @param {string} currentPassword - كلمة المرور الحالية
 * @param {string} newPassword - كلمة المرور الجديدة
 */
async function changePassword(currentPassword, newPassword) {
    // const response = await fetch('/api/auth/change-password', {
    //     method: 'POST',
    //     headers: {
    //         'Content-Type': 'application/json',
    //     },
    //     body: JSON.stringify({ currentPassword, newPassword })
    // });
    // if (!response.ok) throw new Error('Failed to change password');
    // return await response.json();
    
    console.log('Changing password');
    return { success: true };
}

/**
 * حذف جميع البيانات
 * TODO: Replace with actual backend API call
 */
async function resetAllData() {
    // const response = await fetch('/api/reset', {
    //     method: 'POST'
    // });
    // if (!response.ok) throw new Error('Failed to reset data');
    // return await response.json();
    
    localStorage.removeItem(STORAGE_KEYS.customers);
    localStorage.removeItem(STORAGE_KEYS.transactions);
    localStorage.removeItem(STORAGE_KEYS.settings);
    localStorage.removeItem(STORAGE_KEYS.offers);
    ensureStorageInitialized();
    return { success: true };
}

/**
 * تحديث إعدادات النظام
 * TODO: Replace with actual backend API call
 * @param {Object} settings - إعدادات النظام
 */
async function updateSystemSettings(settings) {
    // const response = await fetch('/api/settings/system', {
    //     method: 'PUT',
    //     headers: {
    //         'Content-Type': 'application/json',
    //     },
    //     body: JSON.stringify(settings)
    // });
    // if (!response.ok) throw new Error('Failed to update system settings');
    // return await response.json();
    
    saveSettingsToStorage(settings);
    return { success: true };
}

 function setCustomerVipStatus(phone, isVip) {
     if (!isValidSaudiPhone(phone)) return null;
     return updateCustomer(phone, { isVip: Boolean(isVip) });
 }

 function getOffers() {
     return readJson(STORAGE_KEYS.offers, []);
 }

 function addOffer({ description, audience, images }) {
     const safeAudience = audience === 'vip' ? 'vip' : 'all';
     const offer = {
         id: createId('offer'),
         createdAt: nowIso(),
         description: typeof description === 'string' ? description.trim() : '',
         audience: safeAudience,
         images: Array.isArray(images) ? images : []
     };
     const offers = getOffers();
     offers.unshift(offer);
     writeJson(STORAGE_KEYS.offers, offers);
     return offer;
 }

 function getOffersForCustomer(customer) {
     const offers = getOffers();
     const isVip = Boolean(customer?.isVip);
     return offers.filter(o => o.audience === 'all' || (o.audience === 'vip' && isVip));
 }

// ===== دوال مساعدة =====

/**
 * تأخير (للاستخدام في المحاكاة)
 * @param {number} ms - المدة بالملي ثانية
 */
function delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * التحقق من صحة رقم الهاتف السعودي
 * @param {string} phone - رقم الهاتف
 */
function isValidSaudiPhone(phone) {
    return /^05[0-9]{8}$/.test(phone);
}

/**
 * حساب النقاط من المبلغ
 * @param {number} amount - المبلغ
 * @param {number} rate - معدل التحويل
 */
function calculatePoints(amount, rate = 10) {
    const safeAmount = Number.isFinite(amount) ? amount : 0;
    const safeRate = Number.isFinite(rate) && rate > 0 ? rate : 10;
    return Math.floor(safeAmount / safeRate);
}

 function calculateEarnedPoints(amount) {
     const settings = getSettingsFromStorage();
     const safeAmount = Number.isFinite(amount) ? amount : 0;
     if (settings.minPurchase && safeAmount < settings.minPurchase) return 0;
     const rate = Number.isFinite(settings.pointRate) && settings.pointRate > 0 ? settings.pointRate : 10;
     let points = safeAmount / rate;
     if (settings.roundPoints) {
         points = Math.floor(points);
     } else {
         points = Math.round(points * 100) / 100;
     }
     if (settings.maxPointsPerTransaction && settings.maxPointsPerTransaction > 0) {
         points = Math.min(points, settings.maxPointsPerTransaction);
     }
     return points;
 }

/**
 * تصدير البيانات إلى CSV
 * @param {Array} data - البيانات
 * @param {string} filename - اسم الملف
 */
function exportToCSV(data, filename) {
    if (!data || data.length === 0) {
        showToast('لا توجد بيانات للتصدير', 'error');
        return;
    }
    
    const safeFilename = filename && String(filename).trim() ? String(filename).trim() : 'export.csv';

    const allKeys = new Set();
    data.forEach((row) => {
        if (row && typeof row === 'object') {
            Object.keys(row).forEach(k => allKeys.add(k));
        }
    });
    const headers = Array.from(allKeys);

    const escapeCsvValue = (value) => {
        if (value === null || value === undefined) return '';
        const str = String(value);
        const needsQuotes = /[",\n\r]/.test(str);
        const escaped = str.replace(/"/g, '""');
        return needsQuotes ? `"${escaped}"` : escaped;
    };

    const csvContent = [
        headers.map(escapeCsvValue).join(','),
        ...data.map(row => headers.map(h => escapeCsvValue(row?.[h])).join(','))
    ].join('\n');
    
    // تنزيل الملف
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', safeFilename);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    showToast('تم تصدير البيانات بنجاح', 'success');
}

/**
 * طباعة الصفحة
 */
function printPage() {
    window.print();
}

// ===== معالجة الأخطاء العامة =====
window.addEventListener('error', (event) => {
    console.error('Error occurred:', event.error);
    // يمكن إرسال الأخطاء إلى خدمة تتبع الأخطاء
});

// ===== جاهز للاستخدام =====
console.log('✅ نظام إدارة الولاء جاهز للاستخدام');
console.log('⚠️ تذكير: يجب ربط الدوال بالـ Backend API');

 ensureStorageInitialized();

// Export functions for use in other modules
if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
        checkAuth,
        setupSidebar,
        setupLogout,
        showLoading,
        hideLoading,
        showToast,
        formatNumber,
        formatCurrency,
        formatDate,
        formatDateTime,
        getDashboardData,
        addTransaction,
        getCustomers,
        getCustomerHistory,
        getCustomerByPhone,
        getAllTransactions,
        getSettings,
        updateSettings,
        changePassword,
        resetAllData,
        updateSystemSettings,
        isValidSaudiPhone,
        calculatePoints,
        calculateEarnedPoints,
        exportToCSV,
        printPage,
        redeemPoints,
        updateTransaction,
        cancelTransaction,
        setCustomerVipStatus,
        getOffers,
        addOffer,
        getOffersForCustomer
    };
}