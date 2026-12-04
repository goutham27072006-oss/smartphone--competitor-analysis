
const API_BASE = "http://127.0.0.1:5001";

let phones = [];
let brands = [];
let brandChartInstance = null;
let priceChartInstance = null;

const money = value =>
    value == null || value === ""
        ? "N/A"
        : new Intl.NumberFormat("en-IN", {
            style: "currency",
            currency: "INR",
            maximumFractionDigits: 0
        }).format(Number(value));

const setText = (id, value) => {
    const element = document.getElementById(id);
    if (element) element.textContent = value;
};

async function fetchJSON(endpoint) {
    const response = await fetch(`${API_BASE}${endpoint}`);
    if (!response.ok) {
        throw new Error(`${endpoint} returned HTTP ${response.status}`);
    }
    return response.json();
}

function showDatabaseStatus(connected, message) {
    setText("dbStatus", connected ? "Connected" : "Offline");
    setText("dbMessage", message);
    setText("sidebarStatus", connected ? "API connected" : "API unavailable");

    document.getElementById("statusDot")
        ?.classList.toggle("offline", !connected);
}

async function checkDatabase() {
    try {
        const data = await fetchJSON("/api/health");
        showDatabaseStatus(
            data.status === "success",
            data.status === "success"
                ? "MySQL connected successfully"
                : "Database connection failed"
        );
    } catch (error) {
        console.error("Database error:", error);
        showDatabaseStatus(false, "Start Flask and check MySQL");
    }
}

async function loadDashboard() {
    try {
        const data = await fetchJSON("/api/dashboard");
        setText("totalPhones", data.total_phones ?? "--");
        setText("totalBrands", data.total_brands ?? "--");
    } catch (error) {
        console.error("Dashboard API error:", error);
        setText("totalPhones", "--");
        setText("totalBrands", "--");
    }
}

async function loadPhones() {
    try {
        const data = await fetchJSON("/api/phones");

        if (!Array.isArray(data.phones)) {
            throw new Error("Invalid phone data received.");
        }

        // Keep complete records, including IDs, for comparison.
        phones = data.phones;

        renderPhones(phones);
        updateAveragePrice(phones);
        drawPriceChart(phones);
        drawBrandChart(brands);
        populateComparisonSelectors(phones);

        setText("tableNote", `Showing ${phones.length} smartphone records`);
    } catch (error) {
        console.error("Phones API error:", error);
        phones = [];
        renderPhones([]);
        updateAveragePrice([]);
        drawPriceChart([]);
        populateComparisonSelectors([]);
    }
}

async function loadBrands() {
    try {
        const data = await fetchJSON("/api/brands");

        if (!Array.isArray(data)) {
            throw new Error("Invalid brand data.");
        }

        brands = data;
        renderBrands(brands);
        populateBrandFilter(brands);
        drawBrandChart(brands);
    } catch (error) {
        console.error("Brands API error:", error);
        brands = [];
        renderBrands([]);
    }
}

function renderBrands(brandData) {
    const container = document.getElementById("brandList");
    container.innerHTML = "";

    if (!brandData.length) {
        container.textContent = "No brand information available.";
        drawBrandChart([]);
        return;
    }

    brandData.forEach(brand => {
        const chip = document.createElement("span");
        chip.className = "brand-chip";
        chip.textContent = brand;
        container.appendChild(chip);
    });
}

function populateBrandFilter(brandData) {
    const select = document.getElementById("brandFilter");
    select.innerHTML = '<option value="">All Brands</option>';

    brandData.forEach(brand => {
        const option = document.createElement("option");
        option.value = brand;
        option.textContent = brand;
        select.appendChild(option);
    });
}

function drawBrandChart(brandData) {
    const canvas = document.getElementById("brandChart");
    if (!canvas || typeof Chart === "undefined") return;

    if (brandChartInstance) brandChartInstance.destroy();

    const counts = brandData.map(brand =>
        phones.filter(phone => phone.brand === brand).length
    );

    brandChartInstance = new Chart(canvas, {
        type: "doughnut",
        data: {
            labels: brandData,
            datasets: [{
                data: counts,
                backgroundColor: [
                    "#5798ff", "#9b83ff", "#32d6a0", "#ffb86b",
                    "#f277a5", "#53c6d8", "#c1a1ff", "#f2d16b",
                    "#ed795c", "#8bd17c"
                ],
                borderColor: "#111c2e",
                borderWidth: 4,
                hoverOffset: 8
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            cutout: "72%",
            plugins: {
                legend: {
                    position: "bottom",
                    labels: {
                        color: "#aabbd0",
                        padding: 18,
                        usePointStyle: true,
                        font: { size: 11 }
                    }
                }
            }
        }
    });
}

function drawPriceChart(devices) {
    const canvas = document.getElementById("priceChart");
    if (!canvas || typeof Chart === "undefined") return;

    if (priceChartInstance) priceChartInstance.destroy();

    const validDevices = devices.filter(phone => Number(phone.price_inr) > 0);

    setText(
        "priceNote",
        validDevices.length
            ? `Price comparison of ${validDevices.length} smartphones from your database.`
            : "No smartphone pricing data available."
    );

    priceChartInstance = new Chart(canvas, {
        type: "bar",
        data: {
            labels: validDevices.map(phone => phone.model),
            datasets: [{
                label: "Price (₹)",
                data: validDevices.map(phone => Number(phone.price_inr)),
                backgroundColor: "#5798ff",
                hoverBackgroundColor: "#8dbaff",
                borderRadius: 7,
                maxBarThickness: 42
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: {
                    callbacks: {
                        label: context => money(context.raw)
                    }
                }
            },
            scales: {
                x: {
                    ticks: {
                        color: "#91a4bd",
                        maxRotation: 35,
                        font: { size: 10 }
                    },
                    grid: { display: false }
                },
                y: {
                    beginAtZero: true,
                    ticks: {
                        color: "#91a4bd",
                        callback: value =>
                            "₹" + Number(value).toLocaleString("en-IN")
                    },
                    grid: { color: "#25344a" }
                }
            }
        }
    });
}

function renderPhones(deviceList) {
    const tbody = document.getElementById("phoneTable");
    tbody.innerHTML = "";

    if (!deviceList.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="empty-state">No smartphones found.</td>
            </tr>`;
        setText("tableNote", "No matching records found");
        return;
    }

    deviceList.forEach(phone => {
        const row = document.createElement("tr");
        const values = [
            phone.model || "Unknown Model",
            phone.brand || "Unknown",
            money(phone.price_inr),
            phone.ram_gb ? `${phone.ram_gb} GB` : "N/A",
            phone.storage_gb ? `${phone.storage_gb} GB` : "N/A",
            phone.battery_mah ? `${phone.battery_mah} mAh` : "N/A",
            phone.rear_camera || "N/A"
        ];

        values.forEach((value, index) => {
            const cell = document.createElement("td");
            cell.textContent = value;

            if (index === 0) cell.className = "phone-name";
            if (index === 1) cell.className = "brand-cell";
            if (index === 2) cell.className = "price";

            row.appendChild(cell);
        });

        tbody.appendChild(row);
    });

    setText(
        "tableNote",
        `Showing ${deviceList.length} of ${phones.length} smartphones`
    );
}

function updateAveragePrice(devices) {
    const prices = devices
        .map(phone => Number(phone.price_inr))
        .filter(price => price > 0);

    if (!prices.length) {
        setText("averagePrice", "--");
        return;
    }

    const average = prices.reduce((sum, price) => sum + price, 0) / prices.length;
    setText("averagePrice", money(average));
}

function filterPhones() {
    const search = document.getElementById("phoneSearch")
        .value.toLowerCase().trim();

    const selectedBrand = document.getElementById("brandFilter").value;
    const sortValue = document.getElementById("sortSelect").value;

    let filtered = phones.filter(phone => {
        const searchable = [
            phone.model, phone.brand, phone.processor
        ].join(" ").toLowerCase();

        return searchable.includes(search) &&
            (!selectedBrand || phone.brand === selectedBrand);
    });

    if (sortValue === "low") {
        filtered.sort((a, b) =>
            (Number(a.price_inr) || 0) - (Number(b.price_inr) || 0)
        );
    } else if (sortValue === "high") {
        filtered.sort((a, b) =>
            (Number(b.price_inr) || 0) - (Number(a.price_inr) || 0)
        );
    } else if (sortValue === "name") {
        filtered.sort((a, b) =>
            (a.model || "").localeCompare(b.model || "")
        );
    }

    renderPhones(filtered);
}

// TWO-PHONE COMPARISON

function populateComparisonSelectors(deviceList) {
    ["comparePhone1", "comparePhone2"].forEach(id => {
        const select = document.getElementById(id);
        if (!select) return;

        const previousValue = select.value;
        select.innerHTML = '<option value="">Select smartphone</option>';

        deviceList.forEach(phone => {
            const option = document.createElement("option");
            option.value = phone.id;
            option.textContent = `${phone.brand} ${phone.model}`;
            select.appendChild(option);
        });

        if (deviceList.some(phone => String(phone.id) === previousValue)) {
            select.value = previousValue;
        }
    });
}

function compareValue(value, suffix = "") {
    if (value === null || value === undefined || value === "") return "N/A";
    return `${value}${suffix}`;
}

function getComparisonRows(a, b) {
    return [
        ["Brand", a.brand, b.brand],
        ["Model", a.model, b.model],
        ["Release Year", a.release_year, b.release_year],
        ["Price", a.price_inr, b.price_inr, "lower"],
        ["Display Size", a.display_size_inch, b.display_size_inch, "higher", " inch"],
        ["Display Type", a.display_type, b.display_type],
        ["Resolution", a.resolution, b.resolution],
        ["Refresh Rate", a.refresh_rate_hz, b.refresh_rate_hz, "higher", " Hz"],
        ["Processor", a.processor, b.processor],
        ["RAM", a.ram_gb, b.ram_gb, "higher", " GB"],
        ["Storage", a.storage_gb, b.storage_gb, "higher", " GB"],
        ["Rear Camera", a.rear_camera, b.rear_camera],
        ["Front Camera", a.front_camera, b.front_camera],
        ["Battery", a.battery_mah, b.battery_mah, "higher", " mAh"],
        ["Charging", a.charging_w, b.charging_w, "higher", " W"],
        ["Operating System", a.operating_system, b.operating_system],
        ["Network", a.network, b.network],
        ["Weight", a.weight_g, b.weight_g, "lower", " g"]
    ];
}

function renderComparison(data) {
    const container = document.getElementById("compareResult");
    container.innerHTML = "";

    const { phone1, phone2 } = data;
    const table = document.createElement("table");
    table.className = "comparison-table";

    const thead = document.createElement("thead");
    const header = document.createElement("tr");

    ["Specification", `${phone1.brand} ${phone1.model}`,
        `${phone2.brand} ${phone2.model}`, "Comparison"].forEach(label => {
        const th = document.createElement("th");
        th.textContent = label;
        header.appendChild(th);
    });

    thead.appendChild(header);
    table.appendChild(thead);

    const tbody = document.createElement("tbody");

    getComparisonRows(phone1, phone2).forEach(([label, value1, value2, rule, suffix = ""]) => {
        const row = document.createElement("tr");

        const firstNumber = Number(value1);
        const secondNumber = Number(value2);
        let result = "—";

        if (
            rule &&
            value1 !== null && value1 !== "" &&
            value2 !== null && value2 !== "" &&
            Number.isFinite(firstNumber) &&
            Number.isFinite(secondNumber)
        ) {
            if (firstNumber === secondNumber) {
                result = "Equal";
            } else if (
                (rule === "higher" && firstNumber > secondNumber) ||
                (rule === "lower" && firstNumber < secondNumber)
            ) {
                result = `${phone1.model} leads`;
            } else {
                result = `${phone2.model} leads`;
            }
        }

        [label, compareValue(value1, suffix), compareValue(value2, suffix), result]
            .forEach((value, index) => {
                const cell = document.createElement("td");
                cell.textContent = value;
                if (index === 0) cell.className = "comparison-spec";
                if (index === 3) cell.className = "comparison-result-cell";
                row.appendChild(cell);
            });

        tbody.appendChild(row);
    });

    table.appendChild(tbody);

    const wrapper = document.createElement("div");
    wrapper.className = "table-scroll";
    wrapper.appendChild(table);
    container.appendChild(wrapper);

    setText("compareMessage", "Comparison loaded successfully.");
}

async function compareSelectedPhones() {
    const firstId = document.getElementById("comparePhone1").value;
    const secondId = document.getElementById("comparePhone2").value;

    if (!firstId || !secondId) {
        setText("compareMessage", "Please select both smartphones.");
        document.getElementById("compareResult").innerHTML = "";
        return;
    }

    if (firstId === secondId) {
        setText("compareMessage", "Please select two different smartphones.");
        document.getElementById("compareResult").innerHTML = "";
        return;
    }

    const button = document.getElementById("compareBtn");
    button.disabled = true;
    button.textContent = "Comparing...";

    try {
        const data = await fetchJSON(
            `/api/compare?phone1=${encodeURIComponent(firstId)}&phone2=${encodeURIComponent(secondId)}`
        );
        renderComparison(data);
    } catch (error) {
        console.error("Comparison API error:", error);
        setText("compareMessage", "Unable to compare phones. Check the backend connection.");
        document.getElementById("compareResult").innerHTML = "";
    } finally {
        button.disabled = false;
        button.textContent = "Compare Phones";
    }
}

function setupNavigation() {
    const links = document.querySelectorAll(".nav-link");

    links.forEach(link => {
        link.addEventListener("click", () => {
            links.forEach(item => item.classList.remove("active"));
            link.classList.add("active");
        });
    });
}

async function initializeDashboard() {
    setText("currentDate", new Date().toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric"
    }));

    await Promise.all([
        loadDashboard(),
        loadBrands(),
        checkDatabase(),
        loadPhones()
    ]);
}

// EVENTS

document.getElementById("phoneSearch").addEventListener("input", filterPhones);
document.getElementById("brandFilter").addEventListener("change", filterPhones);
document.getElementById("sortSelect").addEventListener("change", filterPhones);
document.getElementById("compareBtn").addEventListener("click", compareSelectedPhones);

document.getElementById("refreshBtn").addEventListener("click", async () => {
    const button = document.getElementById("refreshBtn");
    button.disabled = true;
    button.textContent = "Refreshing...";

    try {
        await initializeDashboard();
        filterPhones();
    } finally {
        button.disabled = false;
        button.textContent = "↻ Refresh Data";
    }
});

setupNavigation();
initializeDashboard();
