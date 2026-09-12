// =====================================
// Education Manager
// education.js
// =====================================

// ---------- Firebase References ----------

const database = firebase.database();
const storage = firebase.storage();

const educationRef = database.ref("education");

// ---------- Form Elements ----------

const form = document.getElementById("educationForm");

const educationId = document.getElementById("educationId");

const formTitle = document.getElementById("formTitle");

// ---------- Save Button ----------

form.addEventListener("submit", saveEducation);

// ---------- Clear Button ----------

document.getElementById("clearEducationBtn")

.addEventListener("click", clearForm);

// ---------- Page Load ----------

window.onload = function(){

    loadEducation();

}

// =====================================
// Save Education
// =====================================

function saveEducation(e){

    e.preventDefault();

    alert("Next step: Save to Firebase.");

}

// =====================================
// Load Education
// =====================================

function loadEducation(){

    console.log("Loading education...");

}

// =====================================
// Edit Education
// =====================================

function editEducation(id){

    console.log(id);

}

// =====================================
// Delete Education
// =====================================

function deleteEducation(id){

    console.log(id);

}

// =====================================
// Clear Form
// =====================================

function clearForm(){

    form.reset();

    educationId.value = "";

    formTitle.innerHTML = "Add Education";

}

// =====================================
// Logout
// =====================================

function logout(){

    firebase.auth()

    .signOut()

    .then(function(){

        window.location = "login.html";

    });

}