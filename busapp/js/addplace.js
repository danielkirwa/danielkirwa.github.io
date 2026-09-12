let btnaddplace = document.getElementById('btnaddplace')

btnaddplace.addEventListener("click", () =>{
    let txtplace = document.getElementById('txtplace').value
    if(txtplace == ""){
        alert("Please enter a value")
    }else{
        firebase.database().ref("Points").push({
            point: txtplace,
            createdOn : new Date().toString()
        })
        alert("New point added")
        txtplace.value = ""
    }
})