// ============================================
// Analytics Module - التحليلات المتقدمة
// ============================================

let charts = {};

async function loadAnalytics() {
    showLoading();
    
    try {
        const period = document.getElementById('periodSelector').value;

        const analyticsData = await generateAnalyticsData(period);
        
        // Update growth metrics
        updateGrowthMetrics(analyticsData.growth);
        
        // Update top customers
        updateTopCustomers(analyticsData.topCustomers);
        
        // Draw charts
        drawMonthlyComparisonChart(analyticsData.monthlyData);
        drawSalesTrendChart(analyticsData.dailyTrend);
        drawPointsDistributionChart(analyticsData.pointsDistribution);
        drawCustomersGrowthChart(analyticsData.customersGrowth);
        drawTransactionTimesChart(analyticsData.transactionTimes);
        
        // Update predictions
        updatePredictions(analyticsData.predictions);
        
    } catch (error) {
        console.error('Error loading analytics:', error);
        showToast('حدث خطأ في تحميل التحليلات', 'error');
    } finally {
        hideLoading();
    }
}

async function generateAnalyticsData(period) {
    const days = Number.parseInt(period, 10);
    const { transactions } = await getAllTransactions();
    const { customers } = await getCustomers();

    const tx = Array.isArray(transactions) ? transactions : [];
    const customersArr = Array.isArray(customers) ? customers : [];

    const now = new Date();
    const startCurrent = new Date(now);
    startCurrent.setDate(startCurrent.getDate() - (Number.isFinite(days) ? days : 30));
    const startPrevious = new Date(startCurrent);
    startPrevious.setDate(startPrevious.getDate() - (Number.isFinite(days) ? days : 30));

    const currentTx = tx.filter(t => new Date(t.createdAt) >= startCurrent && new Date(t.createdAt) <= now);
    const previousTx = tx.filter(t => new Date(t.createdAt) >= startPrevious && new Date(t.createdAt) < startCurrent);

    const currentSales = currentTx.reduce((sum, t) => sum + (Number(t.amount) > 0 ? Number(t.amount) : 0), 0);
    const previousSales = previousTx.reduce((sum, t) => sum + (Number(t.amount) > 0 ? Number(t.amount) : 0), 0);

    const currentPoints = currentTx.reduce((sum, t) => sum + (Number(t.points) > 0 ? Number(t.points) : 0), 0);
    const previousPoints = previousTx.reduce((sum, t) => sum + (Number(t.points) > 0 ? Number(t.points) : 0), 0);

    const currentCustomers = customersArr.filter(c => c.createdAt ? new Date(c.createdAt) >= startCurrent : false).length;
    const previousCustomers = customersArr.filter(c => c.createdAt ? (new Date(c.createdAt) >= startPrevious && new Date(c.createdAt) < startCurrent) : false).length;

    const currentAvg = currentTx.length ? currentSales / currentTx.length : 0;
    const previousAvg = previousTx.length ? previousSales / previousTx.length : 0;

    const safeGrowth = (current, previous) => {
        if (!Number.isFinite(previous) || previous === 0) {
            return current === 0 ? 0 : 100;
        }
        return ((current - previous) / previous) * 100;
    };

    const topCustomers = [...customersArr]
        .map(c => ({
            name: c.name,
            phone: c.phone,
            points: Number(c.points) || 0,
            transactions: Number(c.totalTransactions) || 0,
            totalSpent: Number(c.totalSpent) || 0
        }))
        .sort((a, b) => b.points - a.points)
        .slice(0, 10)
        .map((c, idx) => ({ rank: idx + 1, ...c }));

    while (topCustomers.length < 10) {
        topCustomers.push({ rank: topCustomers.length + 1, name: '---', phone: '---', points: 0, transactions: 0, totalSpent: 0 });
    }

    const monthlyData = generateMonthlyDataFromTransactions(tx);
    const dailyTrend = generateDailyTrendFromTransactions(tx, Number.isFinite(days) ? days : 30);
    const pointsDistribution = generatePointsDistribution(customersArr);
    const customersGrowth = generateCustomersGrowth(customersArr);
    const transactionTimes = generateTransactionTimes(tx);

    const predictions = {
        sales: currentSales * (1 + Math.max(0, safeGrowth(currentSales, previousSales) / 100) * 0.5),
        customers: Math.floor((customersArr.length || 0) + (currentCustomers * 1.1)),
        points: Math.floor((customersArr.reduce((s, c) => s + (Number(c.points) || 0), 0)) * 1.05),
        avgValue: currentAvg * 1.03
    };

    return {
        growth: {
            sales: { current: currentSales, previous: previousSales, growth: safeGrowth(currentSales, previousSales) },
            customers: { current: currentCustomers, previous: previousCustomers, growth: safeGrowth(currentCustomers, previousCustomers) },
            points: { current: currentPoints, previous: previousPoints, growth: safeGrowth(currentPoints, previousPoints) },
            avgTransaction: { current: currentAvg, previous: previousAvg, growth: safeGrowth(currentAvg, previousAvg) }
        },
        topCustomers,
        monthlyData,
        dailyTrend,
        pointsDistribution,
        customersGrowth,
        transactionTimes,
        predictions
    };
}

function generateMonthlyDataFromTransactions(transactions) {
    const monthNames = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
        'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

    const months = [];
    const sales = [];
    const txCounts = [];

    const now = new Date();
    for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        months.push(monthNames[d.getMonth()]);

        const monthTx = (transactions || []).filter(t => String(t.createdAt || '').slice(0, 7) === key);
        const monthSales = monthTx.reduce((sum, t) => sum + (Number(t.amount) > 0 ? Number(t.amount) : 0), 0);
        sales.push(monthSales);
        txCounts.push(monthTx.length);
    }

    return { months, sales, transactions: txCounts };
}

function generateDailyTrendFromTransactions(transactions, days) {
    const labels = [];
    const data = [];
    const end = new Date();
    const start = new Date(end.getFullYear(), end.getMonth(), end.getDate());
    start.setDate(start.getDate() - (days - 1));

    const bucket = new Map();
    for (let i = 0; i < days; i++) {
        const d = new Date(start);
        d.setDate(d.getDate() + i);
        const key = d.toISOString().slice(0, 10);
        bucket.set(key, 0);
        labels.push(d.toLocaleDateString('ar-SA', { month: 'short', day: 'numeric' }));
    }

    (transactions || []).forEach(t => {
        const key = String(t.createdAt || '').slice(0, 10);
        if (!bucket.has(key)) return;
        const amount = Number(t.amount);
        if (Number.isFinite(amount) && amount > 0) {
            bucket.set(key, bucket.get(key) + amount);
        }
    });

    for (const v of bucket.values()) {
        data.push(v);
    }
    return { labels, data };
}

function generateCustomersGrowth(customers) {
    const labels = [];
    const data = [];
    const now = new Date();

    for (let i = 11; i >= 0; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        labels.push(d.toLocaleDateString('ar-SA', { month: 'short' }));
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        const count = (customers || []).filter(c => String(c.createdAt || '').slice(0, 7) <= key).length;
        data.push(count);
    }

    return { labels, data };
}

function generatePointsDistribution(customers) {
    const ranges = ['0-1000', '1000-5000', '5000-10000', '10000-15000', '15000+'];
    const counts = [0, 0, 0, 0, 0];

    (customers || []).forEach(c => {
        const p = Number(c.points) || 0;
        if (p < 1000) counts[0]++;
        else if (p < 5000) counts[1]++;
        else if (p < 10000) counts[2]++;
        else if (p < 15000) counts[3]++;
        else counts[4]++;
    });

    return { ranges, counts };
}

function generateTransactionTimes(transactions) {
    const hours = ['6-9', '9-12', '12-15', '15-18', '18-21', '21-24'];
    const counts = [0, 0, 0, 0, 0, 0];

    (transactions || []).forEach(t => {
        const d = new Date(t.createdAt);
        const h = d.getHours();
        if (h >= 6 && h < 9) counts[0]++;
        else if (h >= 9 && h < 12) counts[1]++;
        else if (h >= 12 && h < 15) counts[2]++;
        else if (h >= 15 && h < 18) counts[3]++;
        else if (h >= 18 && h < 21) counts[4]++;
        else if (h >= 21 && h < 24) counts[5]++;
    });

    return { hours, counts };
}

function updateGrowthMetrics(growth) {
    // Sales Growth
    updateMetricCard('salesGrowth', 'prevMonthSales', 'currMonthSales', growth.sales);
    
    // Customers Growth
    updateMetricCard('customersGrowth', 'prevMonthCustomers', 'currMonthCustomers', growth.customers, false);
    
    // Points Growth
    updateMetricCard('pointsGrowth', 'prevMonthPoints', 'currMonthPoints', growth.points, false);
    
    // Avg Transaction Growth
    updateMetricCard('avgTransactionGrowth', 'prevAvgTransaction', 'currAvgTransaction', growth.avgTransaction);
}

function updateMetricCard(growthId, prevId, currId, data, isCurrency = true) {
    const growthPercent = data.growth.toFixed(1);
    const growthElement = document.getElementById(growthId);
    
    growthElement.textContent = (data.growth >= 0 ? '+' : '') + growthPercent + '%';
    growthElement.className = 'stat-value ' + (data.growth >= 0 ? 'positive' : 'negative');
    
    if (isCurrency) {
        document.getElementById(prevId).textContent = formatCurrency(data.previous);
        document.getElementById(currId).textContent = formatCurrency(data.current);
    } else {
        document.getElementById(prevId).textContent = formatNumber(Math.floor(data.previous));
        document.getElementById(currId).textContent = formatNumber(Math.floor(data.current));
    }
}

function updateTopCustomers(customers) {
    // Update Top 3
    for (let i = 0; i < 3; i++) {
        const customer = customers[i];
        const rank = i + 1;
        
        document.getElementById(`top${rank}Name`).textContent = customer.name;
        document.getElementById(`top${rank}Phone`).textContent = customer.phone;
        document.getElementById(`top${rank}Points`).textContent = formatNumber(customer.points);
        document.getElementById(`top${rank}Trans`).textContent = customer.transactions;
        document.getElementById(`top${rank}Spent`).textContent = formatCurrency(customer.totalSpent);
    }
    
    // Update 4-10
    const tbody = document.getElementById('topCustomersTableBody');
    tbody.innerHTML = customers.slice(3).map(customer => `
        <tr>
            <td><span class="rank-number">${customer.rank}</span></td>
            <td>
                <div class="customer-cell">
                    <strong>${customer.name}</strong>
                    <small>${customer.phone}</small>
                </div>
            </td>
            <td><span class="badge badge-success">${formatNumber(customer.points)}</span></td>
            <td>${customer.transactions}</td>
            <td><strong>${formatCurrency(customer.totalSpent)}</strong></td>
        </tr>
    `).join('');
}

function updatePredictions(predictions) {
    document.getElementById('salesPrediction').textContent = formatCurrency(predictions.sales);
    document.getElementById('customersPrediction').textContent = predictions.customers;
    document.getElementById('pointsPrediction').textContent = formatNumber(predictions.points);
    document.getElementById('avgValuePrediction').textContent = formatCurrency(predictions.avgValue);
}

// ===== Chart Drawing Functions =====

function drawMonthlyComparisonChart(data) {
    const ctx = document.getElementById('monthlyComparisonChart');
    
    if (charts.monthlyComparison) {
        charts.monthlyComparison.destroy();
    }
    
    charts.monthlyComparison = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: data.months,
            datasets: [
                {
                    label: 'المبيعات (ر.س)',
                    data: data.sales,
                    backgroundColor: 'rgba(59, 130, 246, 0.7)',
                    borderColor: 'rgba(59, 130, 246, 1)',
                    borderWidth: 2,
                    yAxisID: 'y'
                },
                {
                    label: 'عدد المعاملات',
                    data: data.transactions,
                    backgroundColor: 'rgba(16, 185, 129, 0.7)',
                    borderColor: 'rgba(16, 185, 129, 1)',
                    borderWidth: 2,
                    yAxisID: 'y1'
                }
            ]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    rtl: true,
                    textDirection: 'rtl',
                    callbacks: {
                        label: function(context) {
                            let label = context.dataset.label || '';
                            if (label) {
                                label += ': ';
                            }
                            if (context.parsed.y !== null) {
                                if (context.datasetIndex === 0) {
                                    label += formatCurrency(context.parsed.y);
                                } else {
                                    label += formatNumber(context.parsed.y);
                                }
                            }
                            return label;
                        }
                    }
                }
            },
            scales: {
                y: {
                    type: 'linear',
                    display: true,
                    position: 'right',
                    ticks: {
                        callback: function(value) {
                            return formatNumber(value);
                        }
                    }
                },
                y1: {
                    type: 'linear',
                    display: true,
                    position: 'left',
                    grid: {
                        drawOnChartArea: false
                    }
                }
            }
        }
    });
}

function drawSalesTrendChart(data) {
    const ctx = document.getElementById('salesTrendChart');
    
    if (charts.salesTrend) {
        charts.salesTrend.destroy();
    }
    
    charts.salesTrend = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.labels,
            datasets: [{
                label: 'المبيعات اليومية',
                data: data.data,
                borderColor: 'rgba(59, 130, 246, 1)',
                backgroundColor: 'rgba(59, 130, 246, 0.1)',
                fill: true,
                tension: 0.4,
                pointRadius: 3,
                pointHoverRadius: 6
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    rtl: true,
                    callbacks: {
                        label: function(context) {
                            return 'المبيعات: ' + formatCurrency(context.parsed.y);
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true,
                    ticks: {
                        callback: function(value) {
                            return formatNumber(value);
                        }
                    }
                }
            }
        }
    });
}

function drawPointsDistributionChart(data) {
    const ctx = document.getElementById('pointsDistributionChart');
    
    if (charts.pointsDistribution) {
        charts.pointsDistribution.destroy();
    }
    
    charts.pointsDistribution = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: data.ranges,
            datasets: [{
                data: data.counts,
                backgroundColor: [
                    'rgba(239, 68, 68, 0.7)',
                    'rgba(245, 158, 11, 0.7)',
                    'rgba(59, 130, 246, 0.7)',
                    'rgba(16, 185, 129, 0.7)',
                    'rgba(168, 85, 247, 0.7)'
                ],
                borderWidth: 2,
                borderColor: '#fff'
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'bottom',
                    rtl: true,
                    textDirection: 'rtl'
                },
                tooltip: {
                    rtl: true,
                    callbacks: {
                        label: function(context) {
                            return context.label + ': ' + context.parsed + ' عميل';
                        }
                    }
                }
            }
        }
    });
}

function drawCustomersGrowthChart(data) {
    const ctx = document.getElementById('customersGrowthChart');
    
    if (charts.customersGrowth) {
        charts.customersGrowth.destroy();
    }
    
    charts.customersGrowth = new Chart(ctx, {
        type: 'line',
        data: {
            labels: data.labels,
            datasets: [{
                label: 'إجمالي العملاء',
                data: data.data,
                borderColor: 'rgba(16, 185, 129, 1)',
                backgroundColor: 'rgba(16, 185, 129, 0.1)',
                fill: true,
                tension: 0.4,
                pointRadius: 4,
                pointHoverRadius: 7
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    rtl: true,
                    callbacks: {
                        label: function(context) {
                            return 'العملاء: ' + context.parsed.y;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

function drawTransactionTimesChart(data) {
    const ctx = document.getElementById('transactionTimesChart');
    
    if (charts.transactionTimes) {
        charts.transactionTimes.destroy();
    }
    
    charts.transactionTimes = new Chart(ctx, {
        type: 'bar',
        data: {
            labels: data.hours,
            datasets: [{
                label: 'عدد المعاملات',
                data: data.counts,
                backgroundColor: 'rgba(168, 85, 247, 0.7)',
                borderColor: 'rgba(168, 85, 247, 1)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    display: false
                },
                tooltip: {
                    rtl: true,
                    callbacks: {
                        label: function(context) {
                            return 'المعاملات: ' + context.parsed.y;
                        }
                    }
                }
            },
            scales: {
                y: {
                    beginAtZero: true
                }
            }
        }
    });
}

// TODO: Backend API Integration
async function getAnalyticsData(period) {
    // const response = await fetch(`/api/analytics?period=${period}`);
    // if (!response.ok) throw new Error('Failed to fetch analytics data');
    // return await response.json();
    
    console.log('Fetching analytics for period:', period);
    return null;
}