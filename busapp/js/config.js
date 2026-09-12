const firebaseConfig = {
    apiKey: "AIzaSyCW4QP6q373vzvbw_QW2voriE-_ElTsLlU",
    authDomain: "busapp-1b1bf.firebaseapp.com",
    databaseURL: "https://busapp-1b1bf-default-rtdb.europe-west1.firebasedatabase.app/",
    projectId: "busapp-1b1bf",
    storageBucket: "busapp-1b1bf.firebasestorage.app",
    messagingSenderId: "1088744892036",
    appId: "1:1088744892036:web:44756782ad44a1688504d1",
    measurementId: "G-JFD9JLHBGE"
  };

  firebase.initializeApp(firebaseConfig)
  const auth = firebase.auth()
  console.log("connected")