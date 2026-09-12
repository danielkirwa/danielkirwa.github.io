const firebaseConfig = {
  apiKey: "AIzaSyDAE_yYp7v10--jqjroBHOJit-s0GKr0B8",
  authDomain: "test-d739a.firebaseapp.com",
  databaseURL: "https://test-d739a-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "test-d739a",
  storageBucket: "test-d739a.firebasestorage.app",
  messagingSenderId: "666484594781",
  appId: "1:666484594781:web:8b76b8cc589343e34bd5b4",
  measurementId: "G-5C6H5DL53Z"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);

const auth = firebase.auth()

console.log ('connected to firebase')

function  logout() {
  // body...
  firebase.auth().signOut().then(function (){
    window.location.href = "index.html"
  }).catch((error) =>{
    alert("Error while you try to logout")
  })
}