// ==========================================
// INVENTORY.JS
// PART 1
// Firebase v8.10.1
// ==========================================

// ==========================================
// FIREBASE
// ==========================================

const db = firebase.database();

// ==========================================
// ELEMENTS
// ==========================================

// ==========================================
// MODAL
// ==========================================

const priceModal = document.getElementById("priceModal");

const closeModal = document.getElementById("closeModal");
const cancelBtn = document.getElementById("cancelBtn");
const savePriceBtn = document.getElementById("savePriceBtn");

const inventoryNumber = document.getElementById("inventoryNumber");
const category = document.getElementById("category");
const buyingCost = document.getElementById("buyingCost");
const sellingPrice = document.getElementById("sellingPrice");

let currentInventoryId = "";

const inventoryTable = document.getElementById("inventoryTable");

const inventoryItems = document.getElementById("inventoryItems");
const totalPieces = document.getElementById("totalPieces");
const inventoryValue = document.getElementById("inventoryValue");
const potentialRevenue = document.getElementById("potentialRevenue");

const searchInput = document.getElementById("searchInput");

// ==========================================
// LOAD INVENTORY
// ==========================================

db.ref("inventory").on("value", function(snapshot){

    inventoryTable.innerHTML = "";

    let itemCount = 0;
    let piecesCount = 0;
    let value = 0;
    let revenue = 0;

    if(!snapshot.exists()){

        inventoryTable.innerHTML = `
            <tr>
                <td colspan="8" class="empty-table">

                    No Inventory Found.

                </td>
            </tr>
        `;

        inventoryItems.innerHTML = 0;
        totalPieces.innerHTML = 0;
        inventoryValue.innerHTML = "KES 0";
        potentialRevenue.innerHTML = "KES 0";

        return;

    }

    snapshot.forEach(function(child){

        itemCount++;

        const id = child.key;

        const item = child.val();

        let remaining = Number(item.remaining || 0);
         // -----------------------
         // STOCK COLOR
         // -----------------------

         let stockClass = "stock-high";

         if (remaining <= 10) {

             stockClass = "stock-low";

         }
         else if (remaining <= 20) {

             stockClass = "stock-medium";

         }

        let cost = Number(item.costPerItem || 0);

        let target = Number(item.sellingPrice || 0);

        let potentialProfit = (target - cost) * remaining;

         if (potentialProfit < 0) {

             potentialProfit = 0;

         }
        piecesCount += remaining;

        value += remaining * cost;

        revenue += remaining * target;

        // -----------------------
        // STATUS
        // -----------------------

        let statusClass = "active";
        let statusText = "Active";

        if(remaining <= 0){

            statusClass = "out";
            statusText = "Out of Stock";

        }
        else if(remaining <= 10){

            statusClass = "low";
            statusText = "Low Stock";

        }

        inventoryTable.innerHTML += `

<tr>

    <td>${item.inventoryNumber}</td>

    <td>${item.baleNumber}</td>

    <td>${item.category}</td>

    <td>

    <span class="${stockClass}">

        ${remaining}

    </span>

    </td>

    <td>
        KES ${cost.toFixed(2)}
    </td>

    <td>
        KES ${target.toLocaleString()}
    </td>

    <td>

        <strong>

            KES ${potentialProfit.toLocaleString(undefined,{
                minimumFractionDigits:2,
                maximumFractionDigits:2
            })}

        </strong>

    </td>

    <td>

        <span class="status ${statusClass}">

            ${statusText}

        </span>

    </td>

    <td>

        <div class="action-buttons">

            <button
                class="sell-btn"
                data-id="${id}">

                Sell

            </button>

            <button
                class="price-btn"
                data-id="${id}">

                Edit Price

            </button>

            <button
                class="view-btn"
                data-id="${id}">

                View

            </button>

        </div>

    </td>

</tr>

`;

    });

    inventoryItems.innerHTML = itemCount;

    totalPieces.innerHTML =
        piecesCount.toLocaleString();

    inventoryValue.innerHTML =
        "KES " + value.toLocaleString();

    potentialRevenue.innerHTML =
        "KES " + revenue.toLocaleString();

});

// ==========================================
// SELL BUTTON
// ==========================================

document.addEventListener("click", function(e){

    if(e.target.classList.contains("sell-btn")){

        const id = e.target.dataset.id;

        window.location.href =
            "sell.html?id=" + id;

    }

});

// ==========================================
// EDIT PRICE BUTTON
// ==========================================

document.addEventListener("click", function(e){

    if(e.target.classList.contains("price-btn")){

        currentInventoryId = e.target.dataset.id;

        loadInventory(currentInventoryId);

    }

});

// ==========================================
// LOAD INVENTORY
// ==========================================

function loadInventory(id){

    db.ref("inventory/" + id).once("value", function(snapshot){

        if(!snapshot.exists()){

            alert("Inventory not found.");

            return;

        }

        const item = snapshot.val();

        inventoryNumber.value = item.inventoryNumber;

        category.value = item.category;

        buyingCost.value =
            "KES " + Number(item.costPerItem).toFixed(2);

        sellingPrice.value = item.sellingPrice;

        priceModal.style.display = "flex";

    });

}


// ==========================================
// CLOSE MODAL
// ==========================================

function closePriceModal(){

    priceModal.style.display = "none";

}

closeModal.onclick = closePriceModal;

cancelBtn.onclick = closePriceModal;

window.onclick = function(e){

    if(e.target == priceModal){

        closePriceModal();

    }

}

// ==========================================
// SAVE TARGET PRICE
// ==========================================

savePriceBtn.addEventListener("click", function(){

    let price = Number(sellingPrice.value);

    if(price <= 0){

        alert("Enter Target Selling Price");

        sellingPrice.focus();

        return;

    }

    db.ref("inventory/" + currentInventoryId).update({

        sellingPrice: price

    })

    .then(function(){

        alert("Target Price Updated.");

        closePriceModal();

    })

    .catch(function(error){

        alert(error.message);

    });

});

// ==========================================
// SEARCH
// (Part 2)
// ==========================================