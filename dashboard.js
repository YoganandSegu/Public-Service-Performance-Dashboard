// Global variables
let currentData = [];
let originalData = [];
let currentColumns = [];
let charts = [];
let selectedFilters = {};

// Initialize drag and drop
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
});

// Handle file upload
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

// Clean and parse data
function cleanData(data) {
    return data.map(row => {
        const cleanRow = {};
        for (let key in row) {
            const value = row[key];
            // Try to parse as number
            const numValue = parseFloat(value);
            cleanRow[key] = isNaN(numValue) ? value : numValue;
        }
        return cleanRow;
    });
}

// Generate complete dashboard
function generateDashboard() {
    // Clear previous charts
    charts.forEach(chart => {
        if (chart) chart.destroy();
    });
    charts = [];
    selectedFilters = {};

    // Generate KPIs
    generateKPIs();

    // Generate filters
    generateFilters();

    // Generate charts
    generateCharts();

    // Generate data table
    generateDataTable();

    // Generate summary
    generateSummary();

    // Show sections
    document.getElementById('kpiSection').classList.add('active');
    document.getElementById('filterSection').classList.add('active');
    document.getElementById('chartsSection').classList.add('active');
    document.getElementById('dataTableSection').classList.add('active');
    document.getElementById('summarySection').classList.add('active');
}

// Generate KPI Cards
function generateKPIs() {
    const kpiGrid = document.getElementById('kpiGrid');
    kpiGrid.innerHTML = '';

    const numericColumns = getNumericColumns();
    const categoricalColumns = getCategoricalColumns().slice(0, 3);

    const kpis = [];

    // Add numeric KPIs
    numericColumns.slice(0, 2).forEach((col, index) => {
        const values = currentData.map(r => r[col]).filter(v => v !== null && v !== '');
        if (values.length === 0) return;

        const sum = values.reduce((a, b) => a + b, 0);
        const avg = (sum / values.length).toFixed(2);
        const max = Math.max(...values).toFixed(2);

        kpis.push({
            label: `Average ${col}`,
            value: avg,
            index: index % 5
        });
    });

    // Add count KPIs
    categoricalColumns.forEach((col, index) => {
        const uniqueCount = new Set(currentData.map(r => r[col])).size;
        kpis.push({
            label: `Total ${col} Categories`,
            value: uniqueCount,
            index: (index + 2) % 5
        });
    });

    // Add total record count
    kpis.push({
        label: 'Total Records',
        value: currentData.length,
        index: 4
    });

    // Create KPI cards
    kpis.forEach(kpi => {
        const card = document.createElement('div');
        card.className = `kpi-card gradient${kpi.index + 1}`;
        card.innerHTML = `
            <div class="kpi-label">${kpi.label}</div>
            <div class="kpi-value">${kpi.value}</div>
            <div class="kpi-change"><i class="fas fa-info-circle"></i> Current Value</div>
        `;
        kpiGrid.appendChild(card);
    });
}

// Generate Filters/Slicers
function generateFilters() {
    const filterContainer = document.getElementById('filterContainer');
    filterContainer.innerHTML = '';

    const categoricalColumns = getCategoricalColumns().slice(0, 5);

    categoricalColumns.forEach(col => {
        const uniqueValues = [...new Set(currentData.map(r => r[col]))].sort();

        if (uniqueValues.length > 1 && uniqueValues.length <= 50) {
            const filterGroup = document.createElement('div');
            filterGroup.className = 'filter-group';

            const label = document.createElement('label');
            label.textContent = col + ':';

            const select = document.createElement('select');
            select.onchange = () => applyFilters();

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
}

// Apply filters
function applyFilters() {
    // Get all filter selects
    const selects = document.querySelectorAll('.filter-group select');
    selectedFilters = {};

    selects.forEach(select => {
        const label = select.previousElementSibling.textContent.replace(':', '');
        if (select.value !== 'all') {
            selectedFilters[label] = select.value;
        }
    });

    // Filter data
    currentData = originalData.filter(row => {
        for (let key in selectedFilters) {
            if (row[key] !== selectedFilters[key]) {
                return false;
            }
        }
        return true;
    });

    // Regenerate dashboard
    if (currentData.length > 0) {
        refreshDashboard();
    } else {
        showAlert('No data matches the selected filters', 'error');
        currentData = originalData;
    }
}

// Refresh dashboard after filter
function refreshDashboard() {
    // Clear charts
    charts.forEach(chart => {
        if (chart) chart.destroy();
    });
    charts = [];

    // Regenerate KPIs
    generateKPIs();

    // Regenerate charts
    generateCharts();

    // Regenerate data table
    generateDataTable();

    // Regenerate summary
    generateSummary();
}

// Generate Charts
function generateCharts() {
    const chartsGrid = document.getElementById('chartsGrid');
    chartsGrid.innerHTML = '';

    const numericColumns = getNumericColumns();
    const categoricalColumns = getCategoricalColumns();

    // Pie Chart
    if (categoricalColumns.length > 0) {
        createPieChart(chartsGrid, categoricalColumns[0]);
    }

    // Donut Chart
    if (categoricalColumns.length > 0) {
        createDonutChart(chartsGrid, categoricalColumns[0]);
    }

    // Bar Chart
    if (numericColumns.length > 0 && categoricalColumns.length > 0) {
        createBarChart(chartsGrid, categoricalColumns[0], numericColumns[0]);
    }

    // Line Chart
    if (numericColumns.length >= 1) {
        createLineChart(chartsGrid, numericColumns[0]);
    }

    // Histogram
    if (numericColumns.length > 0) {
        createHistogram(chartsGrid, numericColumns[0]);
    }

    // Scatter Plot
    if (numericColumns.length >= 2) {
        createScatterChart(chartsGrid, numericColumns[0], numericColumns[1]);
    }

    // Column Chart
    if (categoricalColumns.length > 0 && numericColumns.length > 0) {
        createColumnChart(chartsGrid, categoricalColumns[0], numericColumns[0]);
    }
}

// Create Pie Chart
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
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
    charts.push(chart);
}

// Create Donut Chart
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
                legend: {
                    position: 'bottom'
                }
            }
        }
    });
    charts.push(chart);
}

// Create Bar Chart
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
                legend: {
                    display: true
                }
            }
        }
    });
    charts.push(chart);
}

// Create Line Chart
function createLineChart(grid, column) {
    const chartData = currentData.slice(0, 20).map(r => r[column]).filter(v => typeof v === 'number');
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

// Create Histogram
function createHistogram(grid, column) {
    const values = currentData.map(r => r[column]).filter(v => typeof v === 'number');
    const min = Math.min(...values);
    const max = Math.max(...values);
    const binCount = Math.min(10, Math.ceil(Math.sqrt(values.length)));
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
            labels: Array(binCount).fill(0).map((_, i) => `${(min + i * binSize).toFixed(1)}-${(min + (i + 1) * binSize).toFixed(1)}`),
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

// Create Scatter Chart
function createScatterChart(grid, xCol, yCol) {
    const data = currentData.filter(r => typeof r[xCol] === 'number' && typeof r[yCol] === 'number').slice(0, 30);
    const scatterData = data.map(r => ({
        x: r[xCol],
        y: r[yCol]
    }));

    const container = createChartContainer(grid, `${xCol} vs ${yCol}`);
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

// Create Column Chart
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
            maintainAspectRatio: false
        }
    });
    charts.push(chart);
}

// Create chart container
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

// Aggregate data for categorical column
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

// Aggregate numeric data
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

// Generate Data Table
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
            html += `<td>${row[col]}</td>`;
        });
        html += '</tr>';
    });

    html += '</tbody></table>';
    tableContainer.innerHTML = html;
}

// Generate Summary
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

    // Numeric data quality
    if (numericColumns.length > 0) {
        const numericQuality = numericColumns.map(col => {
            const values = currentData.map(r => r[col]).filter(v => typeof v === 'number');
            return (values.length / currentData.length * 100).toFixed(1);
        }).reduce((a, b) => a + parseFloat(b), 0) / numericColumns.length;

        summary.excellent = Math.floor(numericQuality / 20);
    }

    // Distribution quality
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

    // Ensure minimum counts
    if (Object.values(summary).every(v => v === 0)) {
        summary.good = Math.ceil(currentData.length / 100);
    }

    // Create summary cards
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

// Utility Functions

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

function generateGradientColors(count) {
    const colors = [
        '#667eea', '#764ba2', '#f093fb', '#f5576c', '#4facfe',
        '#00f2fe', '#43e97b', '#38f9d7', '#fa709a', '#fee140',
        '#9f7aea', '#48bb78', '#ed64a6', '#ecc94b', '#4299e1'
    ];

    return Array(count).fill(0).map((_, i) => colors[i % colors.length]);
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
    // Clear all data
    currentData = [];
    originalData = [];
    currentColumns = [];
    selectedFilters = {};

    // Clear charts
    charts.forEach(chart => {
        if (chart) chart.destroy();
    });
    charts = [];

    // Clear UI
    document.getElementById('fileInput').value = '';
    document.getElementById('kpiGrid').innerHTML = '';
    document.getElementById('filterContainer').innerHTML = '';
    document.getElementById('chartsGrid').innerHTML = '';
    document.getElementById('tableContainer').innerHTML = '';
    document.getElementById('summaryGrid').innerHTML = '';

    // Hide sections
    document.getElementById('kpiSection').classList.remove('active');
    document.getElementById('filterSection').classList.remove('active');
    document.getElementById('chartsSection').classList.remove('active');
    document.getElementById('dataTableSection').classList.remove('active');
    document.getElementById('summarySection').classList.remove('active');

    // Hide reset button
    document.getElementById('resetBtn').style.display = 'none';

    showAlert('Dashboard reset successfully!', 'success');
}
