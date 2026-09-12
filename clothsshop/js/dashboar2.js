// =========================================
// CLOTHS SHOP DASHBOARD
// dashboard.js
// =========================================

// ---------- Dashboard Summary ----------

const dashboard = {
    todayRevenue: 13250,
    todayProfit: 7950,
    itemsSold: 37,
    itemsRemaining: 682,
    inventoryValue: 243500,
    cashInvested: 40000,
    businessValue: 283500,
    monthlyProfit: 78250
};

// ---------- Currency Formatter ----------

function money(amount) {
    return "KES " + Number(amount).toLocaleString();
}

// ---------- Load Dashboard Cards ----------

function loadDashboard() {

    document.getElementById("todayRevenue").innerHTML =
        money(dashboard.todayRevenue);

    document.getElementById("todayProfit").innerHTML =
        money(dashboard.todayProfit);

    document.getElementById("itemsSold").innerHTML =
        dashboard.itemsSold;

    document.getElementById("itemsRemaining").innerHTML =
        dashboard.itemsRemaining;

    document.getElementById("inventoryValue").innerHTML =
        money(dashboard.inventoryValue);

    document.getElementById("cashInvested").innerHTML =
        money(dashboard.cashInvested);

    document.getElementById("businessValue").innerHTML =
        money(dashboard.businessValue);

    document.getElementById("monthlyProfit").innerHTML =
        money(dashboard.monthlyProfit);

}

// =========================================
// SALES CHART
// =========================================

const salesCanvas = document.getElementById("salesChart");

new Chart(salesCanvas, {

    type: "line",

    data: {

        labels: [
            "Mon",
            "Tue",
            "Wed",
            "Thu",
            "Fri",
            "Sat",
            "Sun"
        ],

        datasets: [{

            label: "Sales (KES)",

            data: [
                8000,
                12000,
                9500,
                18000,
                15000,
                22000,
                17000
            ],

            borderColor: "#1EA3FF",

            backgroundColor: "rgba(30,163,255,.15)",

            fill: true,

            tension: .4,

            borderWidth: 3,

            pointRadius: 5

        }]

    },

    options: {

        responsive: true,

        maintainAspectRatio: false,

        plugins: {

            legend: {

                display: false

            }

        },

        scales: {

            y: {

                beginAtZero: true

            }

        }

    }

});

// =========================================
// STOCK CHART
// =========================================

const stockCanvas = document.getElementById("stockChart");

new Chart(stockCanvas, {

    type: "doughnut",

    data: {

        labels: [

            "Official Blazer",

            "Household",

            "Hoodies",

            "Kids",

            "Sweaters"

        ],

        datasets: [{

            data: [

                50,
                80,
                35,
                20,
                40

            ],

            backgroundColor: [

                "#1EA3FF",
                "#00A36C",
                "#FF9800",
                "#DC143C",
                "#8E44AD"

            ],

            borderWidth: 0

        }]

    },

    options: {

        responsive: true,

        maintainAspectRatio: false,

        plugins: {

            legend: {

                position: "bottom"

            }

        }

    }

});

// =========================================
// QUICK ACTION BUTTONS
// =========================================

const buttons = document.querySelectorAll(".action-btn");

buttons[0].addEventListener("click", function () {

    window.location.href = "bales.html";

});

buttons[1].addEventListener("click", function () {

    window.location.href = "bales.html";

});

buttons[2].addEventListener("click", function () {

    window.location.href = "sales.html";

});

buttons[3].addEventListener("click", function () {

    window.location.href = "inventory.html";

});

buttons[4].addEventListener("click", function () {

    window.location.href = "reports.html";

});

// =========================================
// TOP BUTTON
// =========================================

const addButton = document.querySelector(".primary-btn");

addButton.addEventListener("click", function () {

    window.location.href = "bales.html";

});

// =========================================
// AUTO CLOCK
// =========================================

function updateTitle() {

    const title = document.querySelector(".topbar p");

    const now = new Date();

    title.innerHTML =
        "Today • " +
        now.toLocaleDateString() +
        " • " +
        now.toLocaleTimeString();

}

setInterval(updateTitle, 1000);

// =========================================
// LOAD PAGE
// =========================================

window.onload = function () {

    loadDashboard();

    updateTitle();

};