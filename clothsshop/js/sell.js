// ==========================================
// SELL.JS
// PART 1
// Firebase v8.10.1
// ==========================================

// ==========================================
// FIREBASE
// ==========================================

const db = firebase.database();

// ==========================================
// GET INVENTORY ID
// ==========================================

const params = new URLSearchParams(window.location.search);

const inventoryId = params.get("id");

if (!inventoryId) {

    alert("Inventory not found.");

    window.location.href = "inventory.html";

}

// ==========================================
// ELEMENTS
// ==========================================

// Top Details

const inventoryNumber = document.getElementById("inventoryNumber");
const category = document.getElementById("category");
const buyingCost = document.getElementById("buyingCost");
const targetPrice = document.getElementById("targetPrice");
const targetProfit = document.getElementById("targetProfit");
const remaining = document.getElementById("remaining");

// Inputs

const quantity = document.getElementById("quantity");

const sellingPrice = document.getElementById("sellingPrice");

const totalPaid = document.getElementById("totalPaid");

// Sections

const singleSection = document.getElementById("singleSection");

const bulkSection = document.getElementById("bulkSection");

// Summary

const averagePrice = document.getElementById("averagePrice");

const difference = document.getElementById("difference");

const profit = document.getElementById("profit");

const saleStatus = document.getElementById("saleStatus");

const completeSaleBtn = document.getElementById("completeSaleBtn");

// ==========================================
// VARIABLES
// ==========================================

let inventory = null;

let buying = 0;

let target = 0;

// ==========================================
// LOAD INVENTORY
// ==========================================

db.ref("inventory/" + inventoryId).once("value", function(snapshot){

    if(!snapshot.exists()){

        alert("Inventory does not exist.");

        window.location.href = "inventory.html";

        return;

    }

    inventory = snapshot.val();

    buying = Number(inventory.costPerItem);

    target = Number(inventory.sellingPrice);

    inventoryNumber.innerHTML = inventory.inventoryNumber;

    category.innerHTML = inventory.category;

    buyingCost.innerHTML =
        "KES " + buying.toFixed(2);

    targetPrice.innerHTML =
        "KES " + target.toLocaleString();

    targetProfit.innerHTML =
        "KES " + (target - buying).toFixed(2);

    remaining.innerHTML =
        inventory.remaining + " Pieces";

});

// ==========================================
// SALE TYPE
// ==========================================

document.querySelectorAll("input[name='saleType']").forEach(function(radio){

    radio.addEventListener("change", function(){

        if(this.value === "single"){

            singleSection.style.display = "block";

            bulkSection.style.display = "none";

        }

        else{

            singleSection.style.display = "none";

            bulkSection.style.display = "block";

        }

        clearSummary();

    });

});

// ==========================================
// CLEAR SUMMARY
// ==========================================

function clearSummary(){

    averagePrice.innerHTML = "KES 0";

    difference.innerHTML = "KES 0";

    profit.innerHTML = "KES 0";

    saleStatus.innerHTML = "Waiting...";

    saleStatus.className = "";

}

// ==========================================
// LIVE CALCULATIONS
// ==========================================

quantity.addEventListener("input", calculateSale);

sellingPrice.addEventListener("input", calculateSale);

totalPaid.addEventListener("input", calculateSale);

// ==========================================
// CALCULATE
// ==========================================

function calculateSale(){

    if(!inventory) return;

    let qty = Number(quantity.value);

    if(qty <= 0){

        clearSummary();

        return;

    }

    // Cannot sell more than remaining stock

    if(qty > Number(inventory.remaining)){

        saleStatus.innerHTML = "Not enough stock";

        saleStatus.className = "danger";

        return;

    }

    let average = 0;

    let cashReceived = 0;

    // -----------------------
    // SINGLE SALE
    // -----------------------

    if(singleSection.style.display != "none"){

        average = Number(sellingPrice.value);

        cashReceived = average * qty;

    }

    // -----------------------
    // BULK SALE
    // -----------------------

    else{

        cashReceived = Number(totalPaid.value);

        average = cashReceived / qty;

    }

    if(average <= 0){

        clearSummary();

        return;

    }

    // -----------------------
    // DIFFERENCE
    // -----------------------

    let diff = average - target;

    let diffText = "";

    if(diff >= 0){

        diffText = "+KES " + diff.toFixed(2);

    }
    else{

        diffText = "-KES " + Math.abs(diff).toFixed(2);

    }

    // -----------------------
    // PROFIT
    // -----------------------

    let totalProfit =
        (average - buying) * qty;

    // -----------------------
    // PERCENT
    // -----------------------

    let percent =
        ((average - target) / target) * 100;

    // -----------------------
    // STATUS
    // -----------------------

    let status = "";

    let css = "";

    if(average < buying){

        status =
        "🔴 BELOW BUYING COST (" +
        totalProfit.toFixed(2) +
        ")";

        css = "danger";

    }

    else if(average >= target){

        status =
        "🟢 ABOVE TARGET (+" +
        percent.toFixed(1) +
        "%)";

        css = "good";

    }

    else{

        status =
        "🟠 BELOW TARGET (" +
        percent.toFixed(1) +
        "%)";

        css = "warning";

    }

    // -----------------------
    // DISPLAY
    // -----------------------

    averagePrice.innerHTML =
        "KES " +
        average.toFixed(2);

    difference.innerHTML =
        diffText;

    profit.innerHTML =
        "KES " +
        totalProfit.toLocaleString(undefined,{

            minimumFractionDigits:2,

            maximumFractionDigits:2

        });

    saleStatus.innerHTML =
        status;

    saleStatus.className =
        css;

}


// ==========================================
// COMPLETE SALE
// ==========================================

completeSaleBtn.addEventListener("click", completeSale);

function completeSale(){

    if(!inventory){

        return;

    }

    let qty = Number(quantity.value);

    if(qty <= 0){

        alert("Enter Quantity");

        return;

    }

    if(qty > Number(inventory.remaining)){

        alert("Not enough stock.");

        return;

    }

    // ------------------------
    // PRICE
    // ------------------------

    let average = 0;

    let cashReceived = 0;

    if(singleSection.style.display != "none"){

        average = Number(sellingPrice.value);

        cashReceived = average * qty;

    }

    else{

        cashReceived = Number(totalPaid.value);

        average = cashReceived / qty;

    }

    if(average <= 0){

        alert("Enter Selling Price");

        return;

    }

    let totalProfit =
        (average-buying)*qty;

    let status="";

    if(average<buying){

        status="LOSS";

    }

    else if(average>=target){

        status="ABOVE TARGET";

    }

    else{

        status="BELOW TARGET";

    }

    // =====================================
    // SALE NUMBER
    // =====================================

    db.ref("counters/saleNumber").transaction(function(current){

        return (current || 0)+1;

    }, function(error, committed, snap){

        if(error){

            alert(error.message);

            return;

        }

        let number=snap.val();

        let saleNumber="SALE-"+String(number).padStart(5,"0");

        saveSale(saleNumber,qty,average,cashReceived,totalProfit,status);

    });

}

// ==========================================
// SAVE SALE
// ==========================================

function saveSale(

    saleNumber,

    qty,

    average,

    cashReceived,

    totalProfit,

    status

){

    const sale={

        saleNumber:saleNumber,

        inventoryId:inventoryId,

        inventoryNumber:inventory.inventoryNumber,

        baleNumber:inventory.baleNumber,

        category:inventory.category,

        quantity:qty,

        buyingCost:buying,

        targetPrice:target,

        averagePrice:average,

        totalPaid:cashReceived,

        profit:totalProfit,

        status:status,

        createdAt:firebase.database.ServerValue.TIMESTAMP

    };

    db.ref("sales").push(sale)

    .then(function(){

        updateInventory(qty);

    })

    .catch(function(error){

        alert(error.message);

    });

}

// ==========================================
// UPDATE INVENTORY
// ==========================================

function updateInventory(qty){

    let newRemaining =
        Number(inventory.remaining) - qty;

    if(newRemaining < 0){

        newRemaining = 0;

    }

    let updateData = {

        remaining: newRemaining

    };

    if(newRemaining === 0){

        updateData.stockStatus = "Out of Stock";

    }
    else{

        updateData.stockStatus = "Active";

    }

    db.ref("inventory/" + inventoryId)

    .update(updateData)

    .then(function(){

        alert("Sale Completed Successfully.");

        window.location.href = "inventory.html";

    })

    .catch(function(error){

        alert(error.message);

    });

}