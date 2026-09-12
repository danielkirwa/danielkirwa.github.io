// ==========================================
// REPORTS.JS
// PART 1
// Firebase v8
// ==========================================

// ==========================================
// DATABASE
// ==========================================

const db = firebase.database();

// ==========================================
// SUMMARY CARDS
// ==========================================

const totalRevenue = document.getElementById("totalRevenue");
const totalProfit = document.getElementById("totalProfit");
const transactions = document.getElementById("transactions");
const itemsSold = document.getElementById("itemsSold");

const itemsRemaining = document.getElementById("itemsRemaining");
const inventoryValue = document.getElementById("inventoryValue");
const unopenedValue = document.getElementById("unopenedValue");
const businessValue = document.getElementById("businessValue");
const pieMode = document.getElementById("pieMode");

// ==========================================
// FILTER BUTTONS
// ==========================================

const todayBtn = document.getElementById("todayBtn");
const weekBtn = document.getElementById("weekBtn");
const monthBtn = document.getElementById("monthBtn");
const yearBtn = document.getElementById("yearBtn");
const allBtn = document.getElementById("allBtn");

const fromDate = document.getElementById("fromDate");
const toDate = document.getElementById("toDate");
const generateReport =
    document.getElementById("generateReport");

// ==========================================
// TABLES
// ==========================================

const dailyReportTable =
    document.getElementById("dailyReportTable");

const categoryTable =
    document.getElementById("categoryTable");

const balePerformanceTable =
    document.getElementById("balePerformanceTable");

// ==========================================
// DATA STORAGE
// ==========================================

let allSales = [];
let allInventory = [];
let allBales = [];

let currentFilter = "today";

// ==========================================
// TODAY DATE
// ==========================================
function updateTitle() {

    const now = new Date();

    todayDate.innerHTML =
        "Today • " +
        now.toLocaleDateString() +
        " • " +
        now.toLocaleTimeString();

}

setInterval(updateTitle, 1000);
updateTitle()

// ==========================================
// LOAD EVERYTHING
// ==========================================

loadSales();
loadInventory();
loadBales();

// ==========================================
// LOAD SALES
// ==========================================

function loadSales(){

    db.ref("sales").on("value", function(snapshot){

        allSales = [];

        snapshot.forEach(function(child){

            allSales.push({

                id: child.key,

                ...child.val()

            });

        });

        applyFilter();

    });

}

// ==========================================
// LOAD INVENTORY
// ==========================================

function loadInventory(){

    db.ref("inventory").on("value", function(snapshot){

        allInventory = [];

        snapshot.forEach(function(child){

            allInventory.push({

                id: child.key,

                ...child.val()

            });

        });

        applyFilter();

    });

}

// ==========================================
// LOAD BALES
// ==========================================

function loadBales(){

    db.ref("bales").on("value", function(snapshot){

        allBales = [];

        snapshot.forEach(function(child){

            allBales.push({

                id: child.key,

                ...child.val()

            });

        });

        applyFilter();

    });

}

// ==========================================
// APPLY FILTER
// ==========================================

function applyFilter(){

    const filteredSales = filterSales(currentFilter);

    updateSummaryCards(filteredSales);

    updateInventoryCards();

loadSalesTrendChart(filteredSales);

loadCategoryPieChart(filteredSales);

}

// ==========================================
// FILTER SALES
// ==========================================

function filterSales(filter){

    const now = new Date();

    return allSales.filter(function(sale){

        if(sale.returned){

            return false;

        }

        if(!sale.createdAt){

            return false;

        }

        const date = new Date(sale.createdAt);

        switch(filter){

            case "today":

                return (

                    date.toDateString() ===

                    now.toDateString()

                );

            case "week":

                const weekAgo = new Date();

                weekAgo.setDate(now.getDate()-7);

                return date >= weekAgo;

            case "month":

                return (

                    date.getMonth()===now.getMonth() &&

                    date.getFullYear()===now.getFullYear()

                );

            case "year":

                return (

                    date.getFullYear()===

                    now.getFullYear()

                );

            case "all":

                return true;

            default:

                return true;

        }

    });

}

// ==========================================
// UPDATE SUMMARY CARDS
// ==========================================

function updateSummaryCards(sales){

    let revenue = 0;
    let profit = 0;
    let qty = 0;
    let trx = 0;

    sales.forEach(function(sale){

        revenue += Number(sale.totalPaid || 0);

        profit += Number(sale.profit || 0);

        qty += Number(sale.quantity || 0);

        trx++;

    });

    totalRevenue.innerHTML =
        "KES " + revenue.toLocaleString();

    totalProfit.innerHTML =
        "KES " + profit.toLocaleString();

    transactions.innerHTML =
        trx.toLocaleString();

    itemsSold.innerHTML =
        qty.toLocaleString();

}

// ==========================================
// QUICK FILTER BUTTONS
// ==========================================

todayBtn.onclick = function(){

    currentFilter = "today";

    applyFilter();

};

weekBtn.onclick = function(){

    currentFilter = "week";

    applyFilter();

};

monthBtn.onclick = function(){

    currentFilter = "month";

    applyFilter();

};

yearBtn.onclick = function(){

    currentFilter = "year";

    applyFilter();

};

allBtn.onclick = function(){

    currentFilter = "all";

    applyFilter();

};

// ==========================================
// CUSTOM DATE RANGE
// ==========================================

generateReport.onclick = function(){

    if(fromDate.value==="" || toDate.value===""){

        alert("Select both dates.");

        return;

    }

    const from = new Date(fromDate.value);

    const to = new Date(toDate.value);

    to.setHours(23,59,59,999);

    const filtered = allSales.filter(function(sale){

        if(sale.returned){

            return false;

        }

        if(!sale.createdAt){

            return false;

        }

        const date = new Date(sale.createdAt);

        return date>=from && date<=to;

    });

    updateSummaryCards(filtered);

};

// ==========================================
// PART 2
// INVENTORY & BUSINESS VALUE
// ==========================================

function updateInventoryCards(){

    let remainingItems = 0;
    let totalInventoryValue = 0;

    // Inventory
    allInventory.forEach(function(item){

        const remaining =
            Number(item.remaining || 0);

        remainingItems += remaining;

        // Use target price if available,
        // otherwise fall back to buying cost.

        const price = Number(
            item.targetPrice ||
            item.buyingCost ||
            item.costPerItem ||
            0
        );

        totalInventoryValue +=
            remaining * price;

    });

    // Unopened Bales
    let unopenedInvestment = 0;

    allBales.forEach(function(bale){

        const status =
            (bale.status || "").toLowerCase();

        if(status !== "opened"){

            unopenedInvestment +=
                Number(bale.totalCost || 0);

        }

    });

    // Business Value

    const totalBusinessValue =
        totalInventoryValue +
        unopenedInvestment;

    // Display

    itemsRemaining.innerHTML =
        remainingItems.toLocaleString();

    inventoryValue.innerHTML =
        "KES " +
        totalInventoryValue.toLocaleString();

    unopenedValue.innerHTML =
        "KES " +
        unopenedInvestment.toLocaleString();

    businessValue.innerHTML =
        "KES " +
        totalBusinessValue.toLocaleString();

}

// ==========================================
// PART 3
// SALES TREND CHART
// ==========================================


// ==========================================
// SALES TREND CHART
// FILTER AWARE
// ==========================================

let salesTrendChart = null;

function loadSalesTrendChart(sales){

    let grouped = {};

    sales.forEach(function(sale){

        if(sale.returned) return;

        if(!sale.createdAt) return;

        const date = new Date(sale.createdAt);

        const key =

            date.getFullYear() + "-" +

            String(date.getMonth()+1).padStart(2,"0") + "-" +

            String(date.getDate()).padStart(2,"0");

        if(!grouped[key]){

            grouped[key]={

                revenue:0,

                profit:0

            };

        }

        grouped[key].revenue +=

            Number(sale.totalPaid || 0);

        grouped[key].profit +=

            Number(sale.profit || 0);

    });

    const labels = [];
    const revenue = [];
    const profit = [];

    Object.keys(grouped)

        .sort()

        .forEach(function(date){

            labels.push(date);

            revenue.push(grouped[date].revenue);

            profit.push(grouped[date].profit);

        });

    const ctx =

        document

        .getElementById("salesTrendChart")

        .getContext("2d");

    if(salesTrendChart){

        salesTrendChart.destroy();

    }

    salesTrendChart = new Chart(ctx,{

        type:"line",

        data:{

            labels:labels,

            datasets:[

                {

                    label:"Revenue",

                    data:revenue,

                    borderColor:"#1ea3ff",

                    backgroundColor:"rgba(30,163,255,.15)",

                    fill:true,

                    borderWidth:3,

                    tension:.35

                },

                {

                    label:"Profit",

                    data:profit,

                    borderColor:"#00A36C",

                    backgroundColor:"rgba(0,163,108,.15)",

                    fill:true,

                    borderWidth:3,

                    tension:.35

                }

            ]

        },

        options:{

            responsive:true,

            maintainAspectRatio:false,

            plugins:{

                legend:{

                    position:"top"

                }

            },

            scales:{

                y:{

                    beginAtZero:true

                }

            }

        }

    });
}

// ==========================================
// PIE CHART
// ==========================================

let categoryPieChart = null;
// ==========================================
// CATEGORY PIE CHART
// ==========================================

function loadCategoryPieChart(sales){

    const mode = pieMode.value;
    const categoryTotals = {};

    sales.forEach(function(sale){

        if(sale.returned) return;

        const category = sale.category || "Unknown";

        if(!categoryTotals[category]){

            categoryTotals[category] = 0;

        }

        if(mode==="revenue"){

    categoryTotals[category]+=Number(sale.totalPaid||0);

}

else if(mode==="profit"){

    categoryTotals[category]+=Number(sale.profit||0);

}

else{

    categoryTotals[category]+=Number(sale.quantity||0);

}

    });

    const labels = [];
    const values = [];

    Object.keys(categoryTotals).forEach(function(category){

        labels.push(category);

        values.push(categoryTotals[category]);

    });

    const ctx = document
        .getElementById("categoryPieChart")
        .getContext("2d");

    if(categoryPieChart){

        categoryPieChart.destroy();

    }

    categoryPieChart = new Chart(ctx,{

        type:"pie",

        data:{

            labels:labels,

            datasets:[{

                data:values,

                backgroundColor:[

                    "#1ea3ff",
                    "#00A36C",
                    "#ff9800",
                    "#9c27b0",
                    "#f44336",
                    "#009688",
                    "#3f51b5",
                    "#795548",
                    "#607d8b",
                    "#e91e63"

                ],

                borderWidth:2,

                borderColor:"#fff"

            }]

        },

        options:{

            responsive:true,

            maintainAspectRatio:false,

            plugins:{

                legend:{

                    position:"right"

                },

                tooltip:{

                    callbacks:{

                        label:function(context){

    if(mode==="items"){

        return context.label +

            ": " +

            Number(context.raw).toLocaleString() +

            " Items";

    }

    return context.label +

        ": KES " +

        Number(context.raw).toLocaleString();

}

                    }

                }

            }

        }

    });

}

pieMode.onchange=function(){

    const filteredSales=

        filterSales(currentFilter);

    loadCategoryPieChart(filteredSales);

};