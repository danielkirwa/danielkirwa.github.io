// ==========================================
// OPEN BALE.JS
// PART 1
// Firebase v8.10.1
// ==========================================

// ==========================================
// FIREBASE
// ==========================================

const db = firebase.database();

// ==========================================
// GET BALE ID FROM URL
// ==========================================

const params = new URLSearchParams(window.location.search);

const baleId = params.get("id");

if (!baleId) {

    alert("No Bale Selected.");

    window.location.href = "bales.html";

}

// ==========================================
// ELEMENTS
// ==========================================

const baleNumber = document.getElementById("baleNumber");
const baleName = document.getElementById("baleName");
const category = document.getElementById("category");
const totalCost = document.getElementById("totalCost");
const status = document.getElementById("status");

const pieces = document.getElementById("pieces");
const costPerItem = document.getElementById("costPerItem");

const finishBtn = document.getElementById("finishBtn");

// ==========================================
// VARIABLES
// ==========================================

let baleCost = 0;
let baleData = null;

// ==========================================
// LOAD BALE
// ==========================================

db.ref("bales/" + baleId).once("value", function(snapshot){

    if(!snapshot.exists()){

        alert("Bale not found.");

        window.location.href = "bales.html";

        return;

    }

    baleData = snapshot.val();

    baleNumber.innerHTML = baleData.baleNumber;

    baleName.innerHTML = baleData.baleName;

    category.innerHTML = baleData.category;

    totalCost.innerHTML =
        "KES " + Number(baleData.totalCost).toLocaleString();

    status.innerHTML = baleData.status;

    baleCost = Number(baleData.totalCost);

});

// ==========================================
// LIVE COST PER ITEM
// ==========================================

pieces.addEventListener("input", calculateCost);

function calculateCost(){

    let qty = Number(pieces.value);

    if(qty <= 0){

        costPerItem.innerHTML = "KES 0.00";

        return;

    }

    let cost = baleCost / qty;

    costPerItem.innerHTML =
        "KES " + cost.toFixed(2);

}

// ==========================================
// FINISH OPENING BALE
// ==========================================

finishBtn.addEventListener("click", finishOpening);

function finishOpening() {

    let qty = Number(pieces.value);

    if (qty <= 0) {

        alert("Enter Number of Pieces");

        pieces.focus();

        return;

    }

    let itemCost = baleCost / qty;

    // Generate Inventory Number

    db.ref("counters/inventoryNumber").transaction(function(current){

        return (current || 0) + 1;

    }, function(error, committed, snapshot){

        if(error){

            alert(error.message);

            console.error(error);

            return;

        }

        if(!committed){

            alert("Unable to generate Inventory Number.");

            return;

        }

        let sequence = snapshot.val();

        let inventoryNumber =
            "INV-" + String(sequence).padStart(5,"0");

        // Inventory Object

        let inventory = {

            inventorySequence: sequence,

            inventoryNumber: inventoryNumber,

            baleId: baleId,

            baleNumber: baleData.baleNumber,

            baleName: baleData.baleName,

            category: baleData.category,

            quantity: qty,

            remaining: qty,

            costPerItem: Number(itemCost.toFixed(2)),

            sellingPrice: 0,

            totalCost: baleCost,

            createdAt: firebase.database.ServerValue.TIMESTAMP

        };

        // Save Inventory

        db.ref("inventory").push(inventory)

        .then(function(){

            // Update Bale

            return db.ref("bales/" + baleId).update({

                status: "Opened",

                totalPieces: qty,

                costPerItem: Number(itemCost.toFixed(2))

            });

        })

        .then(function(){

            alert("Bale Opened Successfully!");

            window.location.href = "bales.html";

        })

        .catch(function(error){

            alert(error.message);

            console.error(error);

        });

    });

}