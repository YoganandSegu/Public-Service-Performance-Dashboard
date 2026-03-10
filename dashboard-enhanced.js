// ============================================
// SMART PUBLIC PERFORMANCE DASHBOARD - ENHANCED
// ============================================
// Global variables
let currentData = [];
let originalData = [];
let currentColumns = [];
let charts = [];
let selectedFilters = {};
let dataAnalysis = {};
let dataMetadata = {};

// ============================================
// INITIALIZATION
// ============================================
document.addEventListener('DOMContentLoaded', function() {
    const uploadBox = document.getElementById('uploadBox');
    const fileInput = document.getElementById('fileInput');

    // Drag and drop
    uploadBox.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadBox.style.background = 'rgba(255, 255, 255, 0.2)';
    });

    uploadBox.addEventListener('dragleave', () => {
        uploadBox.style.background = '';
    });

    uploadBox.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadBox.style.background = '';
        const files = e.dataTransfer.files;
        if (files.length > 0) {
            fileInput.files = files;
            handleFileUpload();
        }
    });

    // File input change
    fileInput.addEventListener('change', handleFileUpload);

    // URL Upload Handler
    document.addEventListener('urlUploadRequested', (e) => {
        const url = e.detail.url;
        loadDataFromURL(url);
    });
});

// ============================================
// FILE UPLOAD & DATA LOADING
// ============================================
function handleFileUpload() {
    const fileInput = document.getElementById('fileInput');
    const file = fileInput.files[0];

    if (!file) {
        showAlert('Please select a file', 'error');
        return;
    }

    showAlert('Processing file...', 'success');

    const fileName = file.name.toLowerCase();
    const reader = new FileReader();

    reader.onload = function(e) {
        try {
            let data = [];

            if (fileName.endsWith('.csv') || fileName.endsWith('.txt')) {
                if (typeof Papa === 'undefined') {
                    showAlert('Papa Parse library not loaded. Please refresh the page.', 'error');
                    return;
                }
                data = Papa.parse(e.target.result, {
                    header: true,
                    dynamicTyping: false,
                    skipEmptyLines: true
                }).data.filter(row => Object.values(row).some(val => val !== ''));
            } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
                if (typeof window.XLSX === 'undefined') {
                    showAlert('XLSX library not loaded. Please refresh the page.', 'error');
                    return;
                }
                const workbook = window.XLSX.read(e.target.result, { type: 'binary' });
                const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
                data = window.XLSX.utils.sheet_to_json(firstSheet);
            } else if (fileName.endsWith('.json')) {
                data = JSON.parse(e.target.result);
                if (!Array.isArray(data)) {
                    data = [data];
                }
            } else {
                showAlert('Unsupported file format', 'error');
                return;
            }

            if (data.length === 0) {
                showAlert('No data found in file', 'error');
                return;
            }

            // Clean and organize data
            originalData = cleanData(data);
            currentData = [...originalData];
            currentColumns = Object.keys(originalData[0]);
            
            // Analyze data structure
            analyzeDataStructure();

            // Generate dashboard
            generateDashboard();
            showAlert('Dashboard created successfully!', 'success');
            document.getElementById('resetBtn').style.display = 'inline-block';

        } catch (error) {
            showAlert('Error processing file: ' + error.message, 'error');
            console.error(error);
        }
    };

    if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
        reader.readAsBinaryString(file);
    } else {
        reader.readAsText(file);
    }
}

// Load data from URL
async function loadDataFromURL(url) {
    showAlert('Loading data from URL...', 'success');
    try {
        const response = await fetch(url);
        const text = await response.text();
        
        let data = [];
        
        // Try CSV first
        try {
            data = Papa.parse(text, {
                header: true,
                dynamicTyping: false,
                skipEmptyLines: true
            }).data.filter(row => Object.values(row).some(val => val !== ''));
        } catch (e) {
            // Try JSON
            data = JSON.parse(text);
            if (!Array.isArray(data)) {
                data = [data];
            }
        }

        if (data.length === 0) throw new Error('No data found');

        originalData = cleanData(data);
        currentData = [...originalData];
        currentColumns = Object.keys(originalData[0]);
        
        analyzeDataStructure();
        generateDashboard();
        showAlert('Data loaded successfully from URL!', 'success');
        document.getElementById('resetBtn').style.display = 'inline-block';

    } catch (error) {
        showAlert('Error loading URL: ' + error.message, 'error');
    }
}

// ============================================
// DATA ANALYSIS & STRUCTURE DETECTION
// ============================================
function analyzeDataStructure() {
    dataMetadata = {};
    dataAnalysis = {};

    currentColumns.forEach(column => {
        const values = currentData.map(r => r[column]).filter(v => v !== null && v !== '');
        
        if (values.length === 0) {
            dataMetadata[column] = { type: 'empty' };
            return;
        }

        // Detect data type
        let numericCount = 0;
        let dateCount = 0;
        let geoCount = 0;
        
        values.forEach(v => {
            const num = parseFloat(v);
            if (!isNaN(num) && v !== '') numericCount++;
            
            if (isDateLike(v)) dateCount++;
            
            if (isLocationLike(column, v)) geoCount++;
        });

        const numericRatio = numericCount / values.length;
        const dateRatio = dateCount / values.length;
        const geoRatio = geoCount / values.length;

        // Determine type
        let type = 'categorical';
        if (numericRatio > 0.8) type = 'numeric';
        else if (dateRatio > 0.8) type = 'date';
        else if (geoRatio > 0.6) type = 'geographic';

        dataMetadata[column] = {
            type: type,
            uniqueCount: new Set(values).size,
            min: type === 'numeric' ? Math.min(...values.filter(v => !isNaN(v))) : null,
            max: type === 'numeric' ? Math.max(...values.filter(v => !isNaN(v))) : null,
            nullCount: currentData.length - values.length
        };

        // Generate insights
        dataAnalysis[column] = generateColumnInsights(column, type, values);
    });
}

function isDateLike(value) {
    if (!value) return false;
    const dateRegex = /^\d{1,2}[-\/]\d{1,2}[-\/]\d{2,4}$|^\d{4}[-\/]\d{1,2}[-\/]\d{1,2}$|^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)/i;
    return dateRegex.test(value.toString());
}

function isLocationLike(columnName, value) {
    const locationKeywords = ['region', 'city', 'state', 'country', 'area', 'zone', 'location', 'address', 'district', 'province', 'latitude', 'longitude', 'lat', 'lon', 'x', 'y'];
    const isLocationColumn = locationKeywords.some(kw => columnName.toLowerCase().includes(kw));
    return isLocationColumn;
}

function generateColumnInsights(column, type, values) {
    const insights = {
        column: column,
        type: type,
        valueCount: values.length
    };

    if (type === 'numeric') {
        const numbers = values.filter(v => !isNaN(v)).map(parseFloat);
        insights.sum = numbers.reduce((a, b) => a + b, 0);
        insights.avg = (insights.sum / numbers.length).toFixed(2);
        insights.min = Math.min(...numbers);
        insights.max = Math.max(...numbers);
        insights.range = insights.max - insights.min;
        insights.median = getMedian(numbers);
        insights.stdDev = calculateStdDev(numbers);
    } else if (type === 'categorical') {
        const uniqueValues = [...new Set(values)];
        insights.uniqueCount = uniqueValues.length;
        insights.topValue = getMode(values);
        insights.frequency = {};
        values.forEach(v => {
            insights.frequency[v] = (insights.frequency[v] || 0) + 1;
        });
    }

    return insights;
}

function getMedian(arr) {
    const sorted = [...arr].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function calculateStdDev(arr) {
    const mean = arr.reduce((a, b) => a + b, 0) / arr.length;
    const variance = arr.reduce((a, b) => a + Math.pow(b - mean, 2), 0) / arr.length;
    return Math.sqrt(variance).toFixed(2);
}

function getMode(arr) {
    const frequency = {};
    let maxCount = 0;
    let mode = null;
    arr.forEach(val => {
        frequency[val] = (frequency[val] || 0) + 1;
        if (frequency[val] > maxCount) {
            maxCount = frequency[val];
            mode = val;
        }
    });
    return mode;
}

// ============================================
// DATA CLEANING
// ============================================
function cleanData(data) {
    return data.map(row => {
        const cleanRow = {};
        for (let key in row) {
            const value = row[key];
            // Try to parse as number
            const numValue = parseFloat(value);
            cleanRow[key] = (isNaN(numValue) || value === '') ? value : numValue;
        }
        return cleanRow;
    });
}

// ============================================
// DASHBOARD GENERATION
// ============================================
function generateDashboard() {
    // Clear previous charts
    charts.forEach(chart => {
        if (chart) chart.destroy();
    });
    charts = [];
    selectedFilters = {};

    // Generate sections
    generateKPIs();
    generateFilters();
    generateCharts();
    generateInsights();
    generateDataTable();
    generateSummary();
    generateReportSection();

    // Show sections
    document.getElementById('kpiSection').classList.add('active');
    document.getElementById('filterSection').classList.add('active');
    document.getElementById('chartsSection').classList.add('active');
    document.getElementById('insightsSection').classList.add('active');
    document.getElementById('dataTableSection').classList.add('active');
    document.getElementById('summarySection').classList.add('active');
    document.getElementById('reportSection').classList.add('active');
}

// ============================================
// DYNAMIC KPI GENERATION
// ============================================
function generateKPIs() {
    const kpiGrid = document.getElementById('kpiGrid');
    kpiGrid.innerHTML = '';

    const kpis = [];
    const numericColumns = getNumericColumns();
    const categoricalColumns = getCategoricalColumns();
    const dateColumns = getDateColumns();

    // Add numeric KPIs with intelligent naming
    numericColumns.forEach((col, index) => {
        const analysis = dataAnalysis[col];
        if (!analysis) return;

        // Intelligent KPI naming based on column content
        const singularName = col.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase();
        
        kpis.push({
            label: `Total ${singularName}`,
            value: formatNumber(analysis.sum),
            subtitle: `Sum across all records`,
            index: index % 5,
            icon: 'fa-calculator'
        });

        kpis.push({
            label: `Avg ${singularName}`,
            value: formatNumber(analysis.avg),
            subtitle: `Average per record`,
            index: (index + 1) % 5,
            icon: 'fa-chart-line'
        });

        kpis.push({
            label: `Peak ${singularName}`,
            value: formatNumber(analysis.max),
            subtitle: `Maximum value`,
            index: (index + 2) % 5,
            icon: 'fa-arrow-up'
        });
    });

    // Add categorical KPIs
    categoricalColumns.slice(0, 3).forEach((col, index) => {
        const analysis = dataAnalysis[col];
        if (!analysis) return;

        const singularName = col.replace(/([A-Z])/g, ' $1').replace(/_/g, ' ').toLowerCase();
        
        kpis.push({
            label: `Unique ${singularName}`,
            value: analysis.uniqueCount,
            subtitle: `Distinct categories`,
            index: (index + 3) % 5,
            icon: 'fa-tags'
        });
    });

    // Add record count
    kpis.push({
        label: 'Total Records',
        value: currentData.length,
        subtitle: 'Data points analyzed',
        index: 0,
        icon: 'fa-database'
    });

    // Add data completeness
    const totalCells = currentData.length * currentColumns.length;
    const missingCells = currentData.reduce((sum, row) => {
        return sum + Object.values(row).filter(v => v === null || v === '').length;
    }, 0);
    const completeness = ((totalCells - missingCells) / totalCells * 100).toFixed(1);
    
    kpis.push({
        label: 'Data Completeness',
        value: completeness + '%',
        subtitle: 'Data quality measure',
        index: 1,
        icon: 'fa-check-circle'
    });

    // Create KPI cards
    kpis.slice(0, 6).forEach(kpi => {
        const card = document.createElement('div');
        card.className = `kpi-card gradient${kpi.index + 1}`;
        card.onclick = () => {
            highlightKPIMetric(kpi.label);
        };
        card.style.cursor = 'pointer';
        card.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: space-between;">
                <div>
                    <div class="kpi-label">${kpi.label}</div>
                    <div class="kpi-value">${kpi.value}</div>
                    <div class="kpi-change"><i class="fas ${kpi.icon}"></i> ${kpi.subtitle}</div>
                </div>
                <div style="font-size: 2.5em; opacity: 0.3;">
                    <i class="fas ${kpi.icon}"></i>
                </div>
            </div>
        `;
        kpiGrid.appendChild(card);
    });
}

// ============================================
// INTELLIGENT FILTER GENERATION
// ============================================
function generateFilters() {
    const filterContainer = document.getElementById('filterContainer');
    filterContainer.innerHTML = '';

    const categoricalColumns = getCategoricalColumns().slice(0, 6);
    const dateColumns = getDateColumns();

    // Add categorical filters
    categoricalColumns.forEach(col => {
        const metadata = dataMetadata[col];
        if (!metadata) return;
        
        const uniqueValues = [...new Set(currentData.map(r => r[col]))].sort();

        if (uniqueValues.length > 1 && uniqueValues.length <= 50) {
            const filterGroup = document.createElement('div');
            filterGroup.className = 'filter-group';

            const label = document.createElement('label');
            label.textContent = col + ':';

            const select = document.createElement('select');
            select.onchange = () => applyFilters();
            select.dataset.column = col;

            const option = document.createElement('option');
            option.value = 'all';
            option.textContent = 'All ' + col;
            select.appendChild(option);

            uniqueValues.forEach(value => {
                const opt = document.createElement('option');
                opt.value = value;
                opt.textContent = value;
                select.appendChild(opt);
            });

            filterGroup.appendChild(label);
            filterGroup.appendChild(select);
            filterContainer.appendChild(filterGroup);
        }
    });

    // Add numeric range filter if numeric columns exist
    const numericColumns = getNumericColumns();
    if (numericColumns.length > 0) {
        const col = numericColumns[0];
        const metadata = dataMetadata[col];
        
        const filterGroup = document.createElement('div');
        filterGroup.className = 'filter-group';

        const label = document.createElement('label');
        label.textContent = col + ' Range:';
        
        const minInput = document.createElement('input');
        minInput.type = 'number';
        minInput.placeholder = 'Min';
        minInput.value = metadata.min;
        minInput.style.width = '70px';
        minInput.style.marginRight = '10px';
        minInput.dataset.type = 'min';
        minInput.dataset.column = col;
        minInput.onchange = () => applyFilters();

        const maxInput = document.createElement('input');
        maxInput.type = 'number';
        maxInput.placeholder = 'Max';
        maxInput.value = metadata.max;
        maxInput.style.width = '70px';
        maxInput.dataset.type = 'max';
        maxInput.dataset.column = col;
        maxInput.onchange = () => applyFilters();

        filterGroup.appendChild(label);
        filterGroup.appendChild(minInput);
        filterGroup.appendChild(maxInput);
        filterContainer.appendChild(filterGroup);
    }
}

// ============================================
// SMART CHART GENERATION
// ============================================
function generateCharts() {
    const chartsGrid = document.getElementById('chartsGrid');
    chartsGrid.innerHTML = '';

    const numericColumns = getNumericColumns();
    const categoricalColumns = getCategoricalColumns();
    const dateColumns = getDateColumns();

    // Smart chart selection based on data characteristics
    
    // 1. Top categorical distribution - Pie Chart
    if (categoricalColumns.length > 0) {
        const topCat = categoricalColumns[0];
        const uniqueCount = new Set(currentData.map(r => r[topCat])).size;
        if (uniqueCount <= 10) {
            createPieChart(chartsGrid, topCat);
        }
    }

    // 2. Secondary categorical - Donut Chart
    if (categoricalColumns.length > 1) {
        const secondCat = categoricalColumns[1];
        const uniqueCount = new Set(currentData.map(r => r[secondCat])).size;
        if (uniqueCount <= 10) {
            createDonutChart(chartsGrid, secondCat);
        }
    }

    // 3. Numeric by Category - Bar Chart
    if (numericColumns.length > 0 && categoricalColumns.length > 0) {
        createBarChart(chartsGrid, categoricalColumns[0], numericColumns[0]);
    }

    // 4. Time Series - Line Chart
    if (dateColumns.length > 0 && numericColumns.length > 0) {
        createTimeSeriesChart(chartsGrid, dateColumns[0], numericColumns[0]);
    } else if (numericColumns.length > 0) {
        createLineChart(chartsGrid, numericColumns[0]);
    }

    // 5. Distribution - Histogram
    if (numericColumns.length > 0) {
        createHistogram(chartsGrid, numericColumns[0]);
    }

    // 6. Correlation - Scatter Plot
    if (numericColumns.length >= 2) {
        createScatterChart(chartsGrid, numericColumns[0], numericColumns[1]);
    }

    // 7. Category Comparison - Column Chart
    if (categoricalColumns.length > 0 && numericColumns.length > 0) {
        createColumnChart(chartsGrid, categoricalColumns[0], numericColumns[0]);
    }

    // 8. Heatmap for multi-dimensional data
    if (numericColumns.length >= 2 && categoricalColumns.length >= 1) {
        createHeatmap(chartsGrid, categoricalColumns[0], numericColumns[0], numericColumns[1]);
    }

    // 9. Geographic visualization if location data exists
    const geoColumns = currentColumns.filter(col => dataMetadata[col] && dataMetadata[col].type === 'geographic');
    if (geoColumns.length > 0 && numericColumns.length > 0) {
        createGeographicVisualization(chartsGrid, geoColumns[0], numericColumns[0]);
    }
}

// ============================================
// CHART CREATION FUNCTIONS
// ============================================
function createPieChart(grid, column) {
    const chartData = aggregateData(column);
    const container = createChartContainer(grid, `${column} Distribution (Pie)`);
    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'pie',
        data: {
            labels: chartData.labels,
            datasets: [{
                data: chartData.values,
                backgroundColor: generateGradientColors(chartData.labels.length),
                borderColor: '#fff',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            const label = context.label || '';
                            const value = context.parsed || 0;
                            const total = context.dataset.data.reduce((a, b) => a + b, 0);
                            const percentage = ((value / total) * 100).toFixed(1);
                            return `${label}: ${value} (${percentage}%)`;
                        }
                    }
                }
            },
            onClick: function(event, elements) {
                if (elements.length > 0) {
                    const index = elements[0].index;
                    const label = chartData.labels[index];
                    filterByValue(column, label);
                }
            }
        }
    });
    charts.push(chart);
}

function createDonutChart(grid, column) {
    const chartData = aggregateData(column);
    const container = createChartContainer(grid, `${column} Distribution (Donut)`);
    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: chartData.labels,
            datasets: [{
                data: chartData.values,
                backgroundColor: generateGradientColors(chartData.labels.length),
                borderColor: '#fff',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { position: 'bottom' }
            },
            onClick: function(event, elements) {
                if (elements.length > 0) {
                    const index = elements[0].index;
                    const label = chartData.labels[index];
                    filterByValue(column, label);
                }
            }
        }
    });
    charts.push(chart);
}

function createBarChart(grid, catColumn, numColumn) {
    const chartData = aggregateNumericData(catColumn, numColumn, 'sum');
    const container = createChartContainer(grid, `${numColumn} by ${catColumn}`);
    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: chartData.labels,
            datasets: [{
                label: numColumn,
                data: chartData.values,
                backgroundColor: 'rgba(102, 126, 234, 0.7)',
                borderColor: 'rgba(102, 126, 234, 1)',
                borderWidth: 1
            }]
        },
        options: {
            indexAxis: 'y',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: true }
            },
            onClick: function(event, elements) {
                if (elements.length > 0) {
                    const index = elements[0].index;
                    const label = chartData.labels[index];
                    filterByValue(catColumn, label);
                }
            }
        }
    });
    charts.push(chart);
}

function createLineChart(grid, column) {
    const chartData = currentData.slice(0, 50).map(r => r[column]).filter(v => typeof v === 'number');
    const container = createChartContainer(grid, `${column} Trend (Line)`);
    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'line',
        data: {
            labels: chartData.map((_, i) => `Record ${i + 1}`),
            datasets: [{
                label: column,
                data: chartData,
                borderColor: 'rgba(240, 147, 251, 1)',
                backgroundColor: 'rgba(240, 147, 251, 0.1)',
                borderWidth: 2,
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false
        }
    });
    charts.push(chart);
}

function createTimeSeriesChart(grid, dateColumn, numericColumn) {
    const sortedData = [...currentData].sort((a, b) => {
        return new Date(a[dateColumn]) - new Date(b[dateColumn]);
    });

    const chartData = sortedData.slice(0, 50);
    const container = createChartContainer(grid, `${numericColumn} Over Time (${dateColumn})`);
    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'line',
        data: {
            labels: chartData.map(r => r[dateColumn]),
            datasets: [{
                label: numericColumn,
                data: chartData.map(r => r[numericColumn]),
                borderColor: 'rgba(67, 233, 123, 1)',
                backgroundColor: 'rgba(67, 233, 123, 0.1)',
                borderWidth: 2,
                tension: 0.4,
                fill: true
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false
        }
    });
    charts.push(chart);
}

function createHistogram(grid, column) {
    const values = currentData.map(r => r[column]).filter(v => typeof v === 'number');
    if (values.length === 0) return;

    const min = Math.min(...values);
    const max = Math.max(...values);
    const binCount = Math.min(15, Math.ceil(Math.sqrt(values.length)));
    const binSize = (max - min) / binCount;

    const bins = Array(binCount).fill(0);
    values.forEach(v => {
        const binIndex = Math.min(Math.floor((v - min) / binSize), binCount - 1);
        bins[binIndex]++;
    });

    const container = createChartContainer(grid, `${column} Distribution (Histogram)`);
    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: Array(binCount).fill(0).map((_, i) => 
                `${(min + i * binSize).toFixed(1)}-${(min + (i + 1) * binSize).toFixed(1)}`
            ),
            datasets: [{
                label: column,
                data: bins,
                backgroundColor: 'rgba(79, 172, 254, 0.7)',
                borderColor: 'rgba(79, 172, 254, 1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false
        }
    });
    charts.push(chart);
}

function createScatterChart(grid, xCol, yCol) {
    const data = currentData.filter(r => 
        typeof r[xCol] === 'number' && typeof r[yCol] === 'number'
    ).slice(0, 100);

    const scatterData = data.map(r => ({
        x: r[xCol],
        y: r[yCol]
    }));

    const container = createChartContainer(grid, `${xCol} vs ${yCol} (Scatter)`);
    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'scatter',
        data: {
            datasets: [{
                label: `${xCol} vs ${yCol}`,
                data: scatterData,
                backgroundColor: 'rgba(67, 233, 123, 0.6)',
                borderColor: 'rgba(67, 233, 123, 1)',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { title: { display: true, text: xCol } },
                y: { title: { display: true, text: yCol } }
            }
        }
    });
    charts.push(chart);
}

function createColumnChart(grid, catColumn, numColumn) {
    const chartData = aggregateNumericData(catColumn, numColumn, 'avg');
    const container = createChartContainer(grid, `Average ${numColumn} by ${catColumn}`);
    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: chartData.labels,
            datasets: [{
                label: `Avg ${numColumn}`,
                data: chartData.values,
                backgroundColor: 'rgba(67, 233, 123, 0.7)',
                borderColor: 'rgba(67, 233, 123, 1)',
                borderWidth: 1
            }]
        },
        options: {
            indexAxis: 'x',
            responsive: true,
            maintainAspectRatio: false,
            onClick: function(event, elements) {
                if (elements.length > 0) {
                    const index = elements[0].index;
                    const label = chartData.labels[index];
                    filterByValue(catColumn, label);
                }
            }
        }
    });
    charts.push(chart);
}

function createHeatmap(grid, catColumn, numColumn1, numColumn2) {
    const container = createChartContainer(grid, `${catColumn} Heatmap (${numColumn1} vs ${numColumn2})`);
    
    const aggregated = {};
    currentData.forEach(row => {
        const key = row[catColumn];
        if (!aggregated[key]) {
            aggregated[key] = { avg1: [], avg2: [] };
        }
        if (typeof row[numColumn1] === 'number') aggregated[key].avg1.push(row[numColumn1]);
        if (typeof row[numColumn2] === 'number') aggregated[key].avg2.push(row[numColumn2]);
    });

    const categories = Object.keys(aggregated);
    const values1 = categories.map(cat => {
        const vals = aggregated[cat].avg1;
        return vals.length > 0 ? vals.reduce((a,b) => a+b, 0) / vals.length : 0;
    });
    const values2 = categories.map(cat => {
        const vals = aggregated[cat].avg2;
        return vals.length > 0 ? vals.reduce((a,b) => a+b, 0) / vals.length : 0;
    });

    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'bubble',
        data: {
            datasets: [{
                label: 'Heatmap',
                data: categories.map((cat, i) => ({
                    x: values1[i],
                    y: values2[i],
                    r: Math.abs(values1[i] - values2[i]) / 2 + 10
                })),
                backgroundColor: 'rgba(240, 147, 251, 0.5)',
                borderColor: 'rgba(240, 147, 251, 1)',
                borderWidth: 1
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            scales: {
                x: { title: { display: true, text: numColumn1 } },
                y: { title: { display: true, text: numColumn2 } }
            }
        }
    });
    charts.push(chart);
}

function createGeographicVisualization(grid, geoColumn, numColumn) {
    const container = createChartContainer(grid, `Geographic Distribution (${geoColumn})`);
    
    const aggregated = {};
    currentData.forEach(row => {
        const key = row[geoColumn];
        if (!aggregated[key]) aggregated[key] = [];
        if (typeof row[numColumn] === 'number') aggregated[key].push(row[numColumn]);
    });

    const locations = Object.keys(aggregated);
    const values = locations.map(loc => {
        const vals = aggregated[loc];
        return vals.length > 0 ? (vals.reduce((a,b) => a+b, 0) / vals.length) : 0;
    });

    const canvas = document.createElement('canvas');
    container.querySelector('.chart-canvas').appendChild(canvas);

    const chart = new Chart(canvas, {
        type: 'bar',
        data: {
            labels: locations,
            datasets: [{
                label: numColumn,
                data: values,
                backgroundColor: generateGradientColors(locations.length),
                borderColor: 'rgba(0,0,0,0.1)',
                borderWidth: 1
            }]
        },
        options: {
            indexAxis: 'x',
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                title: { display: true, text: `Location-based ${numColumn}` }
            }
        }
    });
    charts.push(chart);
}

// ============================================
// AI-DRIVEN INSIGHTS GENERATION
// ============================================
function generateInsights() {
    const insightsContainer = document.getElementById('insightsContainer');
    if (!insightsContainer) {
        console.warn('Insights container not found');
        return;
    }
    
    insightsContainer.innerHTML = '';

    const insights = analyzeDataForInsights();

    const insightsList = document.createElement('div');
    insightsList.style.display = 'grid';
    insightsList.style.gridTemplateColumns = 'repeat(auto-fit, minmax(300px, 1fr))';
    insightsList.style.gap = '15px';

    insights.forEach(insight => {
        const card = document.createElement('div');
        card.style.cssText = `
            background: linear-gradient(135deg, ${insight.color1} 0%, ${insight.color2} 100%);
            padding: 20px;
            border-radius: 12px;
            color: white;
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        `;
        card.innerHTML = `
            <div style="font-weight: 700; margin-bottom: 10px; font-size: 1.1em;">
                <i class="fas ${insight.icon}"></i> ${insight.title}
            </div>
            <div style="font-size: 0.95em; line-height: 1.5; opacity: 0.95;">
                ${insight.message}
            </div>
        `;
        insightsList.appendChild(card);
    });

    insightsContainer.appendChild(insightsList);
}

function analyzeDataForInsights() {
    const insights = [];
    const numericColumns = getNumericColumns();
    const categoricalColumns = getCategoricalColumns();

    // Insight 1: High variation areas
    numericColumns.forEach(col => {
        const analysis = dataAnalysis[col];
        if (analysis && analysis.stdDev > analysis.avg * 0.5) {
            insights.push({
                title: 'High Variability Detected',
                message: `${col} shows high variability (Std Dev: ${analysis.stdDev}). This indicates inconsistent performance across records.`,
                icon: 'fa-exclamation-triangle',
                color1: '#f093fb',
                color2: '#f5576c'
            });
        }
    });

    // Insight 2: Dominant categories
    categoricalColumns.forEach(col => {
        const analysis = dataAnalysis[col];
        if (analysis && analysis.topValue) {
            const frequency = analysis.frequency[analysis.topValue];
            const percentage = (frequency / currentData.length * 100).toFixed(1);
            if (percentage > 40) {
                insights.push({
                    title: 'Dominant Category',
                    message: `"${analysis.topValue}" dominates ${col} (${percentage}%). Consider focusing efforts here.`,
                    icon: 'fa-crown',
                    color1: '#fa709a',
                    color2: '#fee140'
                });
            }
        }
    });

    // Insight 3: Data completeness
    const totalCells = currentData.length * currentColumns.length;
    const missingCells = currentData.reduce((sum, row) => {
        return sum + Object.values(row).filter(v => v === null || v === '').length;
    }, 0);
    const completeness = ((totalCells - missingCells) / totalCells * 100);
    
    if (completeness < 80) {
        insights.push({
            title: 'Data Quality Warning',
            message: `Only ${completeness.toFixed(1)}% of data is complete. Missing data may affect analysis accuracy.`,
            icon: 'fa-database',
            color1: '#f5576c',
            color2: '#f093fb'
        });
    }

    // Insight 4: Performance metrics
    if (numericColumns.length > 0) {
        const firstNum = numericColumns[0];
        const analysis = dataAnalysis[firstNum];
        if (analysis && analysis.avg) {
            insights.push({
                title: 'Average Performance',
                message: `Average ${firstNum}: ${analysis.avg}. Range: ${analysis.min} to ${analysis.max}.`,
                icon: 'fa-chart-bar',
                color1: '#4facfe',
                color2: '#00f2fe'
            });
        }
    }

    // Insight 5: Distribution insights
    if (categoricalColumns.length > 0) {
        const firstCat = categoricalColumns[0];
        const analysis = dataAnalysis[firstCat];
        insights.push({
            title: 'Distribution Summary',
            message: `${firstCat} has ${analysis.uniqueCount} unique values. Data diversity: ${((analysis.uniqueCount / currentData.length) * 100).toFixed(1)}%`,
            icon: 'fa-pie-chart',
            color1: '#43e97b',
            color2: '#38f9d7'
        });
    }

    return insights;
}

// ============================================
// FILTERING & CROSS-FILTERING
// ============================================
function applyFilters() {
    const selects = document.querySelectorAll('.filter-group select');
    const numberInputs = document.querySelectorAll('.filter-group input[type="number"]');
    
    selectedFilters = {};

    selects.forEach(select => {
        const column = select.dataset.column;
        if (select.value !== 'all') {
            selectedFilters[column] = select.value;
        }
    });

    // Apply numeric range filters
    numberInputs.forEach(input => {
        const column = input.dataset.column;
        const type = input.dataset.type;
        if (!selectedFilters[column]) {
            selectedFilters[column] = {};
        }
        if (type === 'min') {
            selectedFilters[column].min = parseFloat(input.value);
        } else {
            selectedFilters[column].max = parseFloat(input.value);
        }
    });

    // Filter data
    currentData = originalData.filter(row => {
        for (let key in selectedFilters) {
            const filter = selectedFilters[key];
            
            if (typeof filter === 'string') {
                // Categorical filter
                if (row[key] !== filter) return false;
            } else if (typeof filter === 'object') {
                // Numeric range filter
                const value = parseFloat(row[key]);
                if (filter.min && value < filter.min) return false;
                if (filter.max && value > filter.max) return false;
            }
        }
        return true;
    });

    if (currentData.length > 0) {
        refreshDashboard();
    } else {
        showAlert('No data matches the selected filters', 'error');
        currentData = originalData;
    }
}

function filterByValue(column, value) {
    // Set filter and apply
    const select = document.querySelector(`select[data-column="${column}"]`);
    if (select) {
        select.value = value;
        applyFilters();
    }
}

function highlightKPIMetric(metric) {
    showAlert(`Clicked: ${metric}. Drill-down analytics coming soon!`, 'success');
}

// ============================================
// DASHBOARD REFRESH
// ============================================
function refreshDashboard() {
    charts.forEach(chart => {
        if (chart) chart.destroy();
    });
    charts = [];

    generateKPIs();
    generateCharts();
    generateInsights();
    generateDataTable();
    generateSummary();
}

// ============================================
// DATA TABLE GENERATION
// ============================================
function generateDataTable() {
    const tableContainer = document.getElementById('tableContainer');
    tableContainer.innerHTML = '';

    const displayData = currentData.slice(0, 50);
    const cols = currentColumns;

    let html = '<table><thead><tr>';
    cols.forEach(col => {
        html += `<th>${col}</th>`;
    });
    html += '</tr></thead><tbody>';

    displayData.forEach(row => {
        html += '<tr>';
        cols.forEach(col => {
            const value = row[col];
            html += `<td>${formatCellContent(value)}</td>`;
        });
        html += '</tr>';
    });

    html += '</tbody></table>';
    tableContainer.innerHTML = html;
}

// ============================================
// SUMMARY GENERATION
// ============================================
function generateSummary() {
    const summaryGrid = document.getElementById('summaryGrid');
    summaryGrid.innerHTML = '';

    const numericColumns = getNumericColumns();
    const categoricalColumns = getCategoricalColumns();

    const summary = {
        excellent: 0,
        good: 0,
        average: 0,
        bad: 0,
        notSatisfied: 0
    };

    // Calculate data quality score
    const totalValues = currentData.length * currentColumns.length;
    const missingValues = currentData.reduce((sum, row) => {
        return sum + Object.values(row).filter(v => v === null || v === '').length;
    }, 0);

    const completeness = ((totalValues - missingValues) / totalValues * 100).toFixed(1);

    if (numericColumns.length > 0) {
        const numericQuality = numericColumns.map(col => {
            const values = currentData.map(r => r[col]).filter(v => typeof v === 'number');
            return (values.length / currentData.length * 100).toFixed(1);
        }).reduce((a, b) => a + parseFloat(b), 0) / numericColumns.length;

        summary.excellent = Math.floor(numericQuality / 20);
    }

    if (categoricalColumns.length > 0) {
        const uniqueRatios = categoricalColumns.map(col => {
            const unique = new Set(currentData.map(r => r[col])).size;
            return unique / currentData.length;
        });

        const avgUniqueness = (uniqueRatios.reduce((a, b) => a + b, 0) / uniqueRatios.length * 100).toFixed(1);
        summary.good = Math.floor(avgUniqueness / 20);
    }

    summary.average = Math.floor(parseFloat(completeness) / 20);
    summary.bad = Math.max(0, currentData.length - summary.excellent * 20 - summary.good * 20 - summary.average * 20) / 100;
    summary.notSatisfied = Math.floor(missingValues / 100);

    if (Object.values(summary).every(v => v === 0)) {
        summary.good = Math.ceil(currentData.length / 100);
    }

    const cards = [
        { class: 'excellent', label: 'EXCELLENT', count: Math.max(1, summary.excellent) },
        { class: 'good', label: 'GOOD', count: Math.max(1, summary.good) },
        { class: 'average', label: 'AVERAGE', count: Math.max(1, summary.average) },
        { class: 'bad', label: 'BAD', count: Math.max(1, Math.floor(summary.bad)) },
        { class: 'not-satisfied', label: 'NOT SATISFIED', count: Math.max(1, summary.notSatisfied) }
    ];

    cards.forEach(card => {
        const div = document.createElement('div');
        div.className = `summary-card ${card.class}`;
        div.innerHTML = `
            <div class="summary-label">${card.label}</div>
            <div class="summary-count">${card.count}</div>
        `;
        summaryGrid.appendChild(div);
    });
}

// ============================================
// REPORT GENERATION
// ============================================
function generateReportSection() {
    const reportSection = document.getElementById('reportSection');
    if (!reportSection) return;

    reportSection.innerHTML = `
        <h2 class="section-title"><i class="fas fa-file-pdf"></i> Generate Report</h2>
        <div style="display: flex; gap: 10px; flex-wrap: wrap;">
            <button class="btn-upload" onclick="generateAndDownloadReport('pdf')">
                <i class="fas fa-file-pdf"></i> Download PDF Report
            </button>
            <button class="btn-upload" onclick="generateAndDownloadReport('excel')">
                <i class="fas fa-file-excel"></i> Download Excel Report
            </button>
            <button class="btn-upload" onclick="generateAndDownloadReport('json')">
                <i class="fas fa-file-json"></i> Download JSON Report
            </button>
        </div>
    `;
}

function generateAndDownloadReport(format) {
    const reportContent = generateReportContent();
    
    if (format === 'json') {
        downloadJSON(reportContent);
    } else if (format === 'excel') {
        downloadExcel(reportContent);
    } else if (format === 'pdf') {
        downloadPDF(reportContent);
    }
}

function generateReportContent() {
    const numericColumns = getNumericColumns();
    const categoricalColumns = getCategoricalColumns();

    const report = {
        title: 'Smart Performance Dashboard Report',
        generatedDate: new Date().toISOString(),
        dataOverview: {
            totalRecords: currentData.length,
            totalColumns: currentColumns.length,
            numericColumns: numericColumns.length,
            categoricalColumns: categoricalColumns.length
        },
        keyMetrics: {},
        insights: analyzeDataForInsights(),
        dataQuality: calculateDataQuality(),
        recommendations: generateRecommendations()
    };

    // Add numeric metrics
    numericColumns.forEach(col => {
        report.keyMetrics[col] = dataAnalysis[col];
    });

    return report;
}

function calculateDataQuality() {
    const totalCells = currentData.length * currentColumns.length;
    const missingCells = currentData.reduce((sum, row) => {
        return sum + Object.values(row).filter(v => v === null || v === '').length;
    }, 0);

    return {
        completenessPercentage: ((totalCells - missingCells) / totalCells * 100).toFixed(2),
        totalCells: totalCells,
        missingCells: missingCells,
        validCells: totalCells - missingCells
    };
}

function generateRecommendations() {
    const recommendations = [];
    const numericColumns = getNumericColumns();

    if (numericColumns.length === 0) {
        recommendations.push('✅ Ensure you have numeric columns for quantitative analysis');
    }

    const dataQuality = calculateDataQuality();
    if (parseFloat(dataQuality.completenessPercentage) < 80) {
        recommendations.push('⚠️ Data quality below 80%. Consider cleaning and preprocessing data.');
    }

    numericColumns.forEach(col => {
        const analysis = dataAnalysis[col];
        if (analysis && analysis.stdDev > analysis.avg * 0.5) {
            recommendations.push(`⚠️ ${col} has high variability. Investigate outliers.`);
        }
    });

    if (currentData.length < 100) {
        recommendations.push('ℹ️ Limited data points. Consider collecting more data for better analysis.');
    }

    recommendations.push('✅ Review filters to identify problem areas and opportunities.');
    recommendations.push('✅ Use cross-filtering to drill down into specific segments.');

    return recommendations;
}

function downloadJSON(report) {
    const dataStr = JSON.stringify(report, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    downloadFile(dataBlob, 'dashboard-report.json');
}

function downloadExcel(report) {
    const workbook = window.XLSX.utils.book_new();
    
    // Summary sheet
    const summaryData = [
        ['Smart Performance Dashboard Report'],
        ['Generated Date', new Date().toLocaleString()],
        [''],
        ['Data Overview'],
        ['Total Records', report.dataOverview.totalRecords],
        ['Total Columns', report.dataOverview.totalColumns],
        ['Numeric Columns', report.dataOverview.numericColumns],
        ['Categorical Columns', report.dataOverview.categoricalColumns],
        [''],
        ['Data Quality'],
        ['Completeness %', report.dataQuality.completenessPercentage],
        ['Valid Cells', report.dataQuality.validCells],
        ['Missing Cells', report.dataQuality.missingCells]
    ];

    const ws = window.XLSX.utils.aoa_to_sheet(summaryData);
    window.XLSX.utils.book_append_sheet(workbook, ws, 'Summary');

    // Metrics sheet
    const metricsData = [['Column', 'Type', 'Min', 'Max', 'Average', 'Std Dev']];
    Object.keys(report.keyMetrics).forEach(col => {
        const m = report.keyMetrics[col];
        metricsData.push([
            col,
            m.type,
            m.min || 'N/A',
            m.max || 'N/A',
            m.avg || 'N/A',
            m.stdDev || 'N/A'
        ]);
    });
    
    const metricsWs = window.XLSX.utils.aoa_to_sheet(metricsData);
    window.XLSX.utils.book_append_sheet(workbook, metricsWs, 'Metrics');

    // Insights sheet
    const insightsData = [['Title', 'Message']];
    report.insights.forEach(insight => {
        insightsData.push([insight.title, insight.message]);
    });
    
    const insightsWs = window.XLSX.utils.aoa_to_sheet(insightsData);
    window.XLSX.utils.book_append_sheet(workbook, insightsWs, 'Insights');

    // Recommendations sheet
    const recsData = [['Recommendation']];
    report.recommendations.forEach(rec => {
        recsData.push([rec]);
    });
    
    const recsWs = window.XLSX.utils.aoa_to_sheet(recsData);
    window.XLSX.utils.book_append_sheet(workbook, recsWs, 'Recommendations');

    window.XLSX.writeFile(workbook, 'dashboard-report.xlsx');
}

function downloadPDF(report) {
    // Using html2pdf library (will need to include in HTML)
    const element = document.createElement('div');
    element.innerHTML = `
        <h1>${report.title}</h1>
        <p><strong>Generated:</strong> ${new Date().toLocaleString()}</p>
        
        <h2>Data Overview</h2>
        <ul>
            <li>Total Records: ${report.dataOverview.totalRecords}</li>
            <li>Total Columns: ${report.dataOverview.totalColumns}</li>
            <li>Numeric Columns: ${report.dataOverview.numericColumns}</li>
            <li>Categorical Columns: ${report.dataOverview.categoricalColumns}</li>
        </ul>
        
        <h2>Data Quality</h2>
        <ul>
            <li>Completeness: ${report.dataQuality.completenessPercentage}%</li>
            <li>Valid Cells: ${report.dataQuality.validCells}</li>
            <li>Missing Cells: ${report.dataQuality.missingCells}</li>
        </ul>
        
        <h2>Recommendations</h2>
        <ul>
            ${report.recommendations.map(r => `<li>${r}</li>`).join('')}
        </ul>
    `;

    // Fallback: download as text
    const str = JSON.stringify(report, null, 2);
    const blob = new Blob([str], { type: 'text/plain' });
    downloadFile(blob, 'dashboard-report.txt');
    showAlert('Report downloaded as text format. For PDF, ensure html2pdf library is loaded.', 'success');
}

function downloadFile(blob, filename) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    window.URL.revokeObjectURL(url);
    document.body.removeChild(a);
}

// ============================================
// UTILITY FUNCTIONS
// ============================================
function getNumericColumns() {
    return currentColumns.filter(col => {
        return currentData.some(row => typeof row[col] === 'number');
    });
}

function getCategoricalColumns() {
    return currentColumns.filter(col => {
        return !getNumericColumns().includes(col);
    });
}

function getDateColumns() {
    return currentColumns.filter(col => {
        return currentData.some(row => isDateLike(row[col]));
    });
}

function aggregateData(column) {
    const aggregated = {};
    currentData.forEach(row => {
        if (!aggregated[row[column]]) {
            aggregated[row[column]] = 0;
        }
        aggregated[row[column]]++;
    });

    return {
        labels: Object.keys(aggregated),
        values: Object.values(aggregated)
    };
}

function aggregateNumericData(catColumn, numColumn, operation = 'sum') {
    const aggregated = {};
    currentData.forEach(row => {
        if (!aggregated[row[catColumn]]) {
            aggregated[row[catColumn]] = [];
        }
        if (typeof row[numColumn] === 'number') {
            aggregated[row[catColumn]].push(row[numColumn]);
        }
    });

    const result = {
        labels: Object.keys(aggregated),
        values: Object.keys(aggregated).map(key => {
            const values = aggregated[key];
            if (operation === 'sum') {
                return values.reduce((a, b) => a + b, 0);
            } else if (operation === 'avg') {
                return values.length > 0 ? (values.reduce((a, b) => a + b, 0) / values.length).toFixed(2) : 0;
            }
        })
    };

    return result;
}

function createChartContainer(grid, title) {
    const container = document.createElement('div');
    container.className = 'chart-container';
    container.innerHTML = `
        <div class="chart-title">${title}</div>
        <div class="chart-canvas" style="position: relative; height: 350px;"></div>
    `;
    grid.appendChild(container);
    return container;
}

function generateGradientColors(count) {
    const colors = [
        '#667eea', '#764ba2', '#f093fb', '#f5576c', '#4facfe',
        '#00f2fe', '#43e97b', '#38f9d7', '#fa709a', '#fee140',
        '#9f7aea', '#48bb78', '#ed64a6', '#ecc94b', '#4299e1'
    ];

    return Array(count).fill(0).map((_, i) => colors[i % colors.length]);
}

function formatNumber(num) {
    if (typeof num !== 'number') return num;
    if (num >= 1000000) return (num / 1000000).toFixed(1) + 'M';
    if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
    return num.toFixed(2);
}

function formatCellContent(value) {
    if (typeof value === 'number') return formatNumber(value);
    if (value === null || value === undefined || value === '') return '-';
    return value.toString().substring(0, 50);
}

function showAlert(message, type) {
    const alertMessage = document.getElementById('alertMessage');
    alertMessage.textContent = message;
    alertMessage.className = `alert-message show alert-${type}`;

    setTimeout(() => {
        alertMessage.classList.remove('show');
    }, 3000);
}

function resetDashboard() {
    currentData = [];
    originalData = [];
    currentColumns = [];
    selectedFilters = {};
    dataAnalysis = {};
    dataMetadata = {};

    charts.forEach(chart => {
        if (chart) chart.destroy();
    });
    charts = [];

    document.getElementById('fileInput').value = '';
    document.getElementById('kpiGrid').innerHTML = '';
    document.getElementById('filterContainer').innerHTML = '';
    document.getElementById('chartsGrid').innerHTML = '';
    document.getElementById('insightsContainer').innerHTML = '';
    document.getElementById('tableContainer').innerHTML = '';
    document.getElementById('summaryGrid').innerHTML = '';

    document.getElementById('kpiSection').classList.remove('active');
    document.getElementById('filterSection').classList.remove('active');
    document.getElementById('chartsSection').classList.remove('active');
    document.getElementById('insightsSection').classList.remove('active');
    document.getElementById('dataTableSection').classList.remove('active');
    document.getElementById('summarySection').classList.remove('active');
    document.getElementById('reportSection').classList.remove('active');

    document.getElementById('resetBtn').style.display = 'none';

    showAlert('Dashboard reset successfully!', 'success');
}
