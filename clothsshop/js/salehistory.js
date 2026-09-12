// ==========================================
// SALES HISTORY.JS
// PART 1A
// Firebase v8
// ==========================================

// ==========================================
// DATABASE
// ==========================================

const db = firebase.database();

// ==========================================
// ELEMENTS
// ==========================================
const vInventoryNumber = document.getElementById("vInventoryNumber");
const vBaleNumber = document.getElementById("vBaleNumber");

const salesTable = document.getElementById("salesTable");

const todayRevenue = document.getElementById("todayRevenue");
const todayProfit = document.getElementById("todayProfit");
const itemsSold = document.getElementById("itemsSold");
const transactions = document.getElementById("transactions");

const searchInput = document.getElementById("searchInput");


const todayFilter = document.getElementById("todayFilter");
const weekFilter = document.getElementById("weekFilter");
const monthFilter = document.getElementById("monthFilter");
const allFilter = document.getElementById("allFilter");
// ==========================================
// VARIABLES
// ==========================================

let allSales = [];
let currentFilter = "today";
// ==========================================
// LOAD SALES
// ==========================================

loadSales();

function loadSales(){

    db.ref("sales")
    .orderByChild("createdAt")
    .on("value", function(snapshot){

        allSales = [];

        let revenueToday = 0;
        let profitToday = 0;
        let itemsToday = 0;
        let transactionsToday = 0;

        if(!snapshot.exists()){

            salesTable.innerHTML = `
            <tr>
                <td colspan="9">
                    No Sales Found
                </td>
            </tr>
            `;

            todayRevenue.innerHTML = "KES 0";
            todayProfit.innerHTML = "KES 0";
            itemsSold.innerHTML = "0";
            transactions.innerHTML = "0";

            return;

        }

        const today = new Date();

        snapshot.forEach(function(child){

            const sale = child.val();

            allSales.push({

                id: child.key,

                data: sale

            });

            // Ignore returned sales

            if(sale.returned === true){

                return;

            }

            // Today's dashboard only

            if(sale.createdAt){

                const saleDate = new Date(sale.createdAt);

                if(
                    saleDate.getFullYear() === today.getFullYear() &&
                    saleDate.getMonth() === today.getMonth() &&
                    saleDate.getDate() === today.getDate()
                ){

                    revenueToday += Number(sale.totalPaid || 0);

                    profitToday += Number(sale.profit || 0);

                    itemsToday += Number(sale.quantity || 0);

                    transactionsToday++;

                }

            }

        });

        // Newest first

        allSales.reverse();

        // Dashboard

        todayRevenue.innerHTML =
            "KES " + revenueToday.toLocaleString();

        todayProfit.innerHTML =
            "KES " + profitToday.toLocaleString();

        itemsSold.innerHTML =
            itemsToday.toLocaleString();

        transactions.innerHTML =
            transactionsToday.toLocaleString();

        // Display table

        //displaySales(allSales);
            applyFilter();

    });

}

// ==========================================
// DISPLAY SALES
// ==========================================

function displaySales(list){

    salesTable.innerHTML = "";

    if(list.length === 0){

        salesTable.innerHTML = `
        <tr>
            <td colspan="9">
                No Sales Found
            </td>
        </tr>
        `;

        return;

    }

    list.forEach(function(item){

        const sale = item.data;

        // Profit Colour
        let profitClass = "profit-zero";

        if(Number(sale.profit) > 0){

            profitClass = "profit-positive";

        }
        else if(Number(sale.profit) < 0){

            profitClass = "profit-negative";

        }

        // Status Colour
        let statusClass = "above";

        if(sale.status === "BELOW TARGET"){

            statusClass = "below";

        }

        if(sale.status === "LOSS"){

            statusClass = "loss";

        }

        if(sale.returned){

            statusClass = "returned";

        }

        // Date

        let formattedDate = "-";

        if(sale.createdAt){

            let date = new Date(sale.createdAt);

            formattedDate =
                date.toLocaleDateString() +
                " " +
                date.toLocaleTimeString([],{
                    hour:"2-digit",
                    minute:"2-digit"
                });

        }

        salesTable.innerHTML += `

        <tr>

            <td>${sale.saleNumber || "-"}</td>

            <td>

                ${sale.inventoryNumber || "-"}

            </td>

            <td>

                ${sale.baleNumber || "-"}

            </td>

            <td>

                ${sale.category || "-"}

            </td>

            <td>${sale.quantity || 0}</td>

            <td>

                KES ${Number(sale.averagePrice || 0).toLocaleString()}

            </td>

            <td>

                KES ${Number(sale.totalPaid || 0).toLocaleString()}

            </td>

            <td class="${profitClass}">

                KES ${Number(sale.profit || 0).toLocaleString()}

            </td>

            <td>

                <span class="status ${statusClass}">

                    ${sale.returned ? "RETURNED" : (sale.status || "-")}

                </span>

            </td>

            <td>

                <div class="action-buttons">

                    <button
                        class="view-btn"
                        data-id="${item.id}">

                        View

                    </button>

                    ${sale.returned ? "" : `

                    <button
                        class="return-btn"
                        data-id="${item.id}">

                        Return

                    </button>

                    `}

                </div>

            </td>

        </tr>

        `;

    });

}

// ==========================================
// SEARCH SALES
// ==========================================

searchInput.addEventListener("keyup", function(){

    const keyword = searchInput.value
        .toLowerCase()
        .trim();

    if(keyword === ""){

        displaySales(allSales);

        return;

    }

    const filtered = allSales.filter(function(item){

        const sale = item.data;

        return (

            (sale.saleNumber || "")
                .toLowerCase()
                .includes(keyword)

            ||

            (sale.category || "")
                .toLowerCase()
                .includes(keyword)

        );

    });

    displaySales(filtered);

});

// ==========================================
// VIEW SALE
// ==========================================

// Modal

const viewModal = document.getElementById("viewModal");

const closeModal = document.getElementById("closeModal");

const closeViewBtn = document.getElementById("closeViewBtn");

// Fields

const vSaleNumber = document.getElementById("vSaleNumber");
const vCategory = document.getElementById("vCategory");
const vQuantity = document.getElementById("vQuantity");
const vSaleType = document.getElementById("vSaleType");
const vBuyingCost = document.getElementById("vBuyingCost");
const vTargetPrice = document.getElementById("vTargetPrice");
const vAveragePrice = document.getElementById("vAveragePrice");
const vTotalPaid = document.getElementById("vTotalPaid");
const vProfit = document.getElementById("vProfit");
const vStatus = document.getElementById("vStatus");
const vDate = document.getElementById("vDate");

// Close modal

closeModal.onclick = function(){

    viewModal.style.display = "none";

}

closeViewBtn.onclick = function(){

    viewModal.style.display = "none";

}

window.onclick = function(e){

    if(e.target === viewModal){

        viewModal.style.display = "none";

    }

}

// ==========================================
// VIEW BUTTON
// ==========================================

document.addEventListener("click", function(e){

    if(!e.target.classList.contains("view-btn")){

        return;

    }

    const id = e.target.dataset.id;

    db.ref("sales/" + id).once("value")

    .then(function(snapshot){

        if(!snapshot.exists()){

            alert("Sale not found.");

            return;

        }

        const sale = snapshot.val();

        vSaleNumber.innerHTML =
            sale.saleNumber || "-";
            vInventoryNumber.innerHTML =
        sale.inventoryNumber || "-";

        vBaleNumber.innerHTML =
        sale.baleNumber || "-";

        vCategory.innerHTML =
            sale.category || "-";

        vQuantity.innerHTML =
            sale.quantity || 0;

        vSaleType.innerHTML =
            sale.saleType || "-";

        vBuyingCost.innerHTML =
            "KES " +
            Number(sale.buyingCost || 0).toLocaleString();

        vTargetPrice.innerHTML =
            "KES " +
            Number(sale.targetPrice || 0).toLocaleString();

        vAveragePrice.innerHTML =
            "KES " +
            Number(sale.averagePrice || 0).toLocaleString();

        vTotalPaid.innerHTML =
            "KES " +
            Number(sale.totalPaid || 0).toLocaleString();

        vProfit.innerHTML =
            "KES " +
            Number(sale.profit || 0).toLocaleString();

        vStatus.innerHTML =
            sale.returned ? "RETURNED" : sale.status;

        if(sale.createdAt){

            const date = new Date(sale.createdAt);

            vDate.innerHTML =
                date.toLocaleDateString() +
                " " +
                date.toLocaleTimeString();

        }
        else{

            vDate.innerHTML = "-";

        }

        viewModal.style.display = "flex";

    })

    .catch(function(error){

        alert(error.message);

    });

});


function applyFilter(){

    let filtered = [];

    const today = new Date();

    filtered = allSales.filter(function(item){

        const sale = item.data;

        if(!sale.createdAt) return false;

        const saleDate = new Date(sale.createdAt);

        switch(currentFilter){

            case "today":

                return saleDate.toDateString() === today.toDateString();

            case "week":

                const weekAgo = new Date();
                weekAgo.setDate(today.getDate() - 7);

                return saleDate >= weekAgo;

            case "month":

                return saleDate.getMonth() === today.getMonth() &&
                       saleDate.getFullYear() === today.getFullYear();

            case "all":

                return true;

        }

    });

    displaySales(filtered);

}


todayFilter.onclick = function(){

    currentFilter = "today";

    applyFilter();

};

weekFilter.onclick = function(){

    currentFilter = "week";

    applyFilter();

};

monthFilter.onclick = function(){

    currentFilter = "month";

    applyFilter();

};

allFilter.onclick = function(){

    currentFilter = "all";

    applyFilter();

};