let btnaddbus = document.getElementById('btnaddbus')
let bustable = document.getElementById("bustable")


btnaddbus.addEventListener("click", ()=>{
    let txtbusplate = document.getElementById('txtbusplate').value
    let txtbuscapacity = document.getElementById('txtbuscapacity').value

    if (txtbusplate == "" || txtbuscapacity == ""){
        alert("Fill all the details")
    }else{
       if(txtbuscapacity < 14 || txtbuscapacity > 62){
        alert("Please check on bus capacity")
       }else{
        firebase.database().ref("Buses").push({
            plateNumber: txtbusplate,
            capacity: txtbuscapacity
        })
        alert("New bus added ")
       }
    }
    
})

// load bus 

firebase.database().ref("Buses").on("value", (snapshot) =>{
    bustable.innerHTML = ""
    let count = 1
    snapshot.forEach((childSnapshot) =>{
        let data = childSnapshot.val()
        let id = childSnapshot.key
        let row = `
        <tr>
        <td>${count}</td>
        <td>${data.plateNumber}</td>
        <td>${data.capacity}</td>
        <td>
        <button >Update</button>
          <button class="btn-red" onclick="deletebus('${id}')">Delete</button>
          <button class="btn-green">Add route</button
        </td>
        </tr>
        `
        bustable.innerHTML += row
        count ++
    })
})

function deletebus(id){
if (confirm("Are you sure you want to delete bus ")){
    firebase.database().ref("Buses/" + id).remove()
    alert("Bus was deleted ")
}
}