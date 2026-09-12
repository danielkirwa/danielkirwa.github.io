// ==========================================
// BALES.JS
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

const modal = document.getElementById("baleModal");

const addBaleBtn = document.getElementById("addBaleBtn");
const closeModalBtn = document.getElementById("closeModal");
const cancelBtn = document.getElementById("cancelBtn");
const saveBaleBtn = document.getElementById("saveBaleBtn");

const baleNumber = document.getElementById("baleNumber");
const baleName = document.getElementById("baleName");
const category = document.getElementById("category");
const supplier = document.getElementById("supplier");

const purchasePrice = document.getElementById("purchasePrice");
const transportCost = document.getElementById("transportCost");
const otherExpenses = document.getElementById("otherExpenses");

const purchaseDate = document.getElementById("purchaseDate");
const notes = document.getElementById("notes");
const totalCost = document.getElementById("totalCost");

// ==========================================
// SET TODAY DATE
// ==========================================

purchaseDate.value = new Date().toISOString().split("T")[0];

// ==========================================
// LOAD NEXT BALE NUMBER
// ==========================================

loadNextBaleNumber();

function loadNextBaleNumber() {

    db.ref("counters/baleNumber").once("value", function(snapshot) {

        let next = (snapshot.val() || 0) + 1;

        baleNumber.value =
            "BL-" + String(next).padStart(5, "0");

    });

}

// ==========================================
// OPEN MODAL
// ==========================================

addBaleBtn.addEventListener("click", function () {

    loadNextBaleNumber();

    modal.style.display = "flex";

});

// ==========================================
// CLOSE MODAL
// ==========================================

function closeModal() {

    modal.style.display = "none";

}

closeModalBtn.addEventListener("click", closeModal);

cancelBtn.addEventListener("click", closeModal);

window.addEventListener("click", function (e) {

    if (e.target === modal) {

        closeModal();

    }

});

// ==========================================
// CALCULATE TOTAL COST
// ==========================================

purchasePrice.addEventListener("input", calculateTotal);

transportCost.addEventListener("input", calculateTotal);

otherExpenses.addEventListener("input", calculateTotal);

function calculateTotal() {

    let price = Number(purchasePrice.value) || 0;

    let transport = Number(transportCost.value) || 0;

    let other = Number(otherExpenses.value) || 0;

    let total = price + transport + other;

    totalCost.value = "KES " + total.toLocaleString();

}

// ==========================================
// CLEAR FORM
// ==========================================

function clearForm() {

    baleName.value = "";

    category.selectedIndex = 0;

    supplier.value = "";

    purchasePrice.value = "";

    transportCost.value = 0;

    otherExpenses.value = 0;

    purchaseDate.value =
        new Date().toISOString().split("T")[0];

    notes.value = "";

    totalCost.value = "KES 0";

    loadNextBaleNumber();

}

// ==========================================
// SAVE BUTTON
// ==========================================

saveBaleBtn.addEventListener("click", saveBale);

// ==========================================
// SAVE BALE
// (continues in Part 2)
// ==========================================

function saveBale() {

    if (baleName.value.trim() === "") {

        alert("Enter Bale Name");

        baleName.focus();

        return;

    }

    if (category.value === "") {

        alert("Select Category");

        category.focus();

        return;

    }

    if (purchasePrice.value === "") {

        alert("Enter Purchase Price");

        purchasePrice.focus();

        return;

    }

    let total =
        (Number(purchasePrice.value) || 0) +
        (Number(transportCost.value) || 0) +
        (Number(otherExpenses.value) || 0);

        // ==========================================
    // GENERATE BALE NUMBER
    // ==========================================

    db.ref("counters/baleNumber").transaction(function(currentNumber){

        return (currentNumber || 0) + 1;

    }, function(error, committed, snapshot){

        if(error){

            alert(error.message);

            console.error(error);

            return;

        }

        if(!committed){

            alert("Unable to generate Bale Number.");

            return;

        }

        const sequence = snapshot.val();

        const generatedNumber =
            "BL-" + String(sequence).padStart(5,"0");

        let bale = {

            baleSequence: sequence,

            baleNumber: generatedNumber,

            baleName: baleName.value.trim(),

            category: category.value,

            supplier: supplier.value.trim(),

            purchasePrice: Number(purchasePrice.value),

            transportCost: Number(transportCost.value),

            otherExpenses: Number(otherExpenses.value),

            totalCost: total,

            purchaseDate: purchaseDate.value,

            notes: notes.value.trim(),

            status: "Unopened",

            totalPieces: 0,

            costPerItem: 0,

            createdAt: firebase.database.ServerValue.TIMESTAMP

        };

        db.ref("bales").push(bale)

        .then(function(){

            alert("Bale Saved Successfully!");

            clearForm();

            closeModal();

        })

        .catch(function(error){

            alert(error.message);

            console.error(error);

        });

    });

}

// ==========================================
// LOAD BALES
// ==========================================

db.ref("bales").on("value", function (snapshot) {

    const table = document.getElementById("baleTable");

    table.innerHTML = "";

    let totalBales = 0;
    let opened = 0;
    let unopened = 0;
    let investment = 0;

    if (!snapshot.exists()) {

        table.innerHTML = `
            <tr>
                <td colspan="8" class="empty-table">
                    No bales found.
                </td>
            </tr>
        `;

        document.getElementById("totalBales").innerHTML = 0;
        document.getElementById("openedBales").innerHTML = 0;
        document.getElementById("unopenedBales").innerHTML = 0;
        document.getElementById("totalInvestment").innerHTML = "KES 0";

        return;
    }

    snapshot.forEach(function (child) {

        totalBales++;

        const bale = child.val();
        const id = child.key;

        if (bale.status === "Opened") {
            opened++;
        } else {
            unopened++;
        }

        investment += Number(bale.totalCost || 0);

        table.innerHTML += `

        <tr>

            <td>${bale.baleNumber || "-"}</td>

            <td>${bale.baleName}</td>

            <td>${bale.category}</td>

            <td>${bale.supplier || "-"}</td>

            <td>KES ${Number(bale.totalCost || 0).toLocaleString()}</td>

            <td>${bale.totalPieces > 0 ? bale.totalPieces : "-"}</td>

            <td>
                <span class="status ${bale.status.toLowerCase()}">
                    ${bale.status}
                </span>
            </td>

            <td>

                <div class="action-buttons">

                    <button
                        class="view-btn"
                        data-id="${id}">
                        View
                    </button>

                    <button
                        class="open-btn"
                        data-id="${id}"
                        ${bale.status === "Opened" ? "disabled" : ""}>
                        Open
                    </button>

                    <button
                        class="edit-btn"
                        data-id="${id}">
                        Edit
                    </button>

                    <button
                        class="delete-btn"
                        data-id="${id}">
                        Delete
                    </button>

                </div>

            </td>

        </tr>

        `;

    });

    document.getElementById("totalBales").innerHTML = totalBales;
    document.getElementById("openedBales").innerHTML = opened;
    document.getElementById("unopenedBales").innerHTML = unopened;
    document.getElementById("totalInvestment").innerHTML =
        "KES " + investment.toLocaleString();

});

// ==========================================
// OPEN BALE
// ==========================================

document.addEventListener("click", function (e) {

    if (e.target.classList.contains("open-btn")) {

        const baleId = e.target.dataset.id;

        window.location.href = "openbale.html?id=" + baleId;

    }

});