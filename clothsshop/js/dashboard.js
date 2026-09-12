// ==========================================
// DASHBOARD.JS
// PART 1
// Firebase v8
// ==========================================

// ==========================================
// DATABASE
// ==========================================

const db = firebase.database();

// ==========================================
// ELEMENTS
// ==========================================

const todayDate = document.getElementById("todayDate");

const todayRevenue = document.getElementById("todayRevenue");
const todayProfit = document.getElementById("todayProfit");
const todaySales = document.getElementById("todaySales");
const todayItems = document.getElementById("todayItems");

const recentSales = document.getElementById("recentSales");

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
// LOAD TODAY'S SALES
// ==========================================

loadSales();


function loadSales() {

    db.ref("sales").on("value", function (snapshot) {

        let revenue = 0;
        let profit = 0;
        let transactions = 0;
        let items = 0;

        recentSales.innerHTML = "";

        if (!snapshot.exists()) {

            todayRevenue.innerHTML = "KES 0";
            todayProfit.innerHTML = "KES 0";
            todaySales.innerHTML = "0";
            todayItems.innerHTML = "0";

            recentSales.innerHTML = `
                <tr>
                    <td colspan="5">
                        No Sales Yet
                    </td>
                </tr>
            `;

            return;
        }

        const today = new Date();

        let salesList = [];

        snapshot.forEach(function (child) {

            salesList.push({

                id: child.key,

                data: child.val()

            });

        });

        // Newest first

        salesList.reverse();

        // Dashboard calculations

        salesList.forEach(function (item) {

            const sale = item.data;

            // Ignore returned sales

            if (sale.returned === true) {

                return;

            }

            if (!sale.createdAt) {

                return;

            }

            const saleDate = new Date(sale.createdAt);

            if (

                saleDate.getDate() === today.getDate() &&

                saleDate.getMonth() === today.getMonth() &&

                saleDate.getFullYear() === today.getFullYear()

            ) {

                revenue += Number(sale.totalPaid || 0);

                profit += Number(sale.profit || 0);

                transactions++;

                items += Number(sale.quantity || 0);

            }

        });

        // Dashboard

        todayRevenue.innerHTML =
            "KES " + revenue.toLocaleString();

        todayProfit.innerHTML =
            "KES " + profit.toLocaleString();

        todaySales.innerHTML =
            transactions.toLocaleString();

        todayItems.innerHTML =
            items.toLocaleString();

        // ==========================================
        // RECENT SALES (Latest 5)
        // ==========================================

        let count = 0;

        salesList.forEach(function (item) {

            if (count >= 5) return;

            const sale = item.data;

            if (sale.returned) return;

            recentSales.innerHTML += `

            <tr>

                <td>${sale.saleNumber}</td>

                <td>${sale.category}</td>

                <td>${sale.quantity}</td>

                <td>

                    KES ${Number(sale.totalPaid).toLocaleString()}

                </td>

                <td>

                    KES ${Number(sale.profit).toLocaleString()}

                </td>

            </tr>

            `;

            count++;

        });

        if (count === 0) {

            recentSales.innerHTML = `

            <tr>

                <td colspan="5">

                    No Sales Yet

                </td>

            </tr>

            `;

        }

    });

}

// ==========================================
// PART 2
// LOAD BALES
// ==========================================

const totalBales = document.getElementById("totalBales");
const openBales = document.getElementById("openBales");

loadBales();

function loadBales(){

    db.ref("bales").on("value", function(snapshot){

        let total = 0;
        let opened = 0;

        if(!snapshot.exists()){

            totalBales.innerHTML = "0";
            openBales.innerHTML = "0";

            return;

        }

        snapshot.forEach(function(child){

            total++;

            const bale = child.val();

            if((bale.status || "").toLowerCase() === "opened"){

                opened++;

            }

        });

        totalBales.innerHTML =
            total.toLocaleString();

        openBales.innerHTML =
            opened.toLocaleString();

    });

}

// ==========================================
// PART 3
// LOAD INVENTORY
// ==========================================

const inventoryItems = document.getElementById("inventoryItems");
const inventoryValue = document.getElementById("inventoryValue");
const lowStockTable = document.getElementById("lowStockTable");

loadInventory();

function loadInventory(){

    db.ref("inventory").on("value", function(snapshot){

        let totalItems = 0;
        let totalValue = 0;

        lowStockTable.innerHTML = "";

        if(!snapshot.exists()){

            inventoryItems.innerHTML = "0";
            inventoryValue.innerHTML = "KES 0";

            lowStockTable.innerHTML = `

            <tr>

                <td colspan="4">

                    No Inventory

                </td>

            </tr>

            `;

            return;

        }

        let lowCount = 0;

        snapshot.forEach(function(child){

            totalItems++;

            const item = child.val();

            const remaining =
                Number(item.remaining || 0);

            const targetPrice =
                Number(item.targetPrice || 0);

            // Estimated value of remaining stock
            totalValue += remaining * targetPrice;

            // Low stock alert (5 or fewer)
            if(remaining <= 5){

                lowCount++;

                let status = "Low";

                let statusClass = "low";

                if(remaining === 0){

                    status = "Out";

                    statusClass = "out";

                }

                lowStockTable.innerHTML += `

                <tr>

                    <td>

                        ${item.inventoryNumber || "-"}

                    </td>

                    <td>

                        ${item.category || "-"}

                    </td>

                    <td>

                        ${remaining}

                    </td>

                    <td>

                        <span class="status ${statusClass}">

                            ${status}

                        </span>

                    </td>

                </tr>

                `;

            }

        });

        inventoryItems.innerHTML =
            totalItems.toLocaleString();

        inventoryValue.innerHTML =
            "KES " + totalValue.toLocaleString();

        if(lowCount === 0){

            lowStockTable.innerHTML = `

            <tr>

                <td colspan="4">

                    No Low Stock Items

                </td>

            </tr>

            `;

        }

    });

}
