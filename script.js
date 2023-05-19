
//Language
var lang = "en";
document.getElementById('apply-button').addEventListener('click', async function() {
  lang = document.getElementById('language-select').value;
  localStorage.setItem('language', lang);

  esp = document.getElementById('lang_es');
  eng = document.getElementById('lang_en');
  switch (lang) {
    case 'en':
      esp.style.display = 'none';
      eng.style.display = 'block';
      break;
    case 'es':
      esp.style.display = 'block';
      eng.style.display = 'none';
      break;
  }
});
// document.getElementById('language').addEventListener('click', async function() {
//   lang = document.getElementById('language').options[document.getElementById('language').selectedIndex].value
// });

// Fetch the chats from the JSON file
async function fetchChats() {
  try {
    var response;
    var lang = document.getElementById('language-select').value;
      switch (lang) {
        case 'en':
          response = await fetch('chats.json');
          break;
        case 'es':
          response = await fetch('chats_es_adaptacion.json');
          break;
      }
    const chats = await response.json();
    return chats;
  } catch (error) {
    console.error('Error fetching chats:', error);
    return [];
  }
}

// Load a chat conversation based on the chat index
let currentChatIndex = 1;
async function loadChat(chatIndex) {
  const chats = await fetchChats();

  // Hide other chats
  var chatLinks;
  if (lang == "en") {
     chatLinks = document.getElementById('lang_en').getElementsByTagName('a');

  } else {
    chatLinks = document.getElementById('lang_es').getElementsByTagName('a');
  }
  for (let i = 0; i < chatLinks.length; i++) {
    if (i +1== chatIndex){
      chatLinks[i].classList.add("active");
    } else {
      chatLinks[i].classList.remove("active");
    }
      if (chatIndex == 10 && i != 0){
        chatLinks[i].classList.remove("show");
        chatLinks[i].classList.add("hidden"); 
      } else if (chatIndex > i){
        chatLinks[i].classList.remove("hidden");
        chatLinks[i].classList.add("show");
      }      
  }
  
  const chatMessages = chats[chatIndex - 1];
  const chatMessagesContainer = document.getElementById('chat-messages');
  chatMessagesContainer.innerHTML = '';

  let delay = 0; // Initial delay
  chatMessages.forEach((message, index) => {
    
    if (message.delay !== undefined){
        delay += message.delay;
      } else {
        delay += getRandomNormal(text = message.message);
        }
    console.log(`${message.message}, ${delay}`);
    const timeId = setTimeout(() => {
      const messageElement = document.createElement('div'); // div for bubble message
      messageElement.classList.add('message-container'); // add class to div
      messageElement.classList.add(message.sender); // add sub-class to div
      if (!(["self","admin"].includes(message.sender))){
        messageElement.innerHTML = `
          <div class="message"><b>${message.sender}</b><br> ${message.message}</div>
        `;
      } else {
        messageElement.innerHTML = `
          <div class="message">${message.message}</div>
        `;
      }
      chatMessagesContainer.appendChild(messageElement); // add message to parent div

      chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
      
      if (index === chatMessages.length - 1) {
        previousTimeout = setTimeout(() => {
          // Show the next chat when the current chat is complete
          chatLinks[chatIndex].classList.remove("hidden");
          chatLinks[chatIndex].classList.add("show");
        }, getRandomNormal(text = 'ignore',mean = 4000, sd = 800)); 
      }
    }, delay);

    // stop timeout when move to other chat
    for (var i = 0 ; i < chatLinks.length; i++) {
      chatLinks[i].addEventListener('click' , stopTimeout ) ; 
    }
    function stopTimeout() {
      clearTimeout(timeId);
      console.log('Timeout stopped.');
    }
  });
  currentChatIndex = chatIndex; // update current chat
}

// Generate a random normal waiting time given text length or mean&sd
function getRandomNormal(text = 'ignore', mean = null, sd = null) {
  if (text != 'ignore'){
    let words_per_second = 1.5;
    let word_length = text.split(' ').length;
    let inter = 1.5;
  
    mean = (inter + word_length)*(1/words_per_second)*1000;
    sd = mean/10;
  } 

  let u = 0, v = 0;
  while (u === 0) u = Math.random(); // Ensuring 0 < u < 1
  while (v === 0) v = Math.random(); // Ensuring 0 < v < 1
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  const randomValue = mean + z * sd;
  return Math.round(randomValue);
}


// Toggle between light and dark themes (not working)
function toggleTheme() {
  const body = document.body;
  body.classList.toggle('dark-theme');
}
var div = document.getElementById("chat-content");

// Function to check if the div content has overflowed
function checkScroll() {
  // Compare the div's scroll height with its client height
  if (div.scrollHeight > div.clientHeight) {
    div.scrollTop = div.scrollHeight; // Scroll to the bottom
  }
}
// Monitor changes in the div content
div.addEventListener("DOMNodeInserted", checkScroll);

// login form
document.getElementById('login-form').addEventListener('submit', function(event) {
  event.preventDefault();
  var username = document.getElementById('username').value;
  var password = document.getElementById('password').value;

  // Here, you can add your own logic to handle the login process
  // For this example, let's just display an error message if the username or password is empty
  if (username === 'i' && password === 'z') {
    document.getElementById('login-form').innerHTML = `<div class="d-flex flex-column align-items-center justify-content-center">
      <div class="row">
          <div class="spinner-border text-success" role="status">
              
          </div>
        </div>
        <div class="row">
          <strong style="color:white;">Starting server</strong>
        </div>
    </div> `;
    setTimeout(() => {
      // add first z messsage
      document.getElementById('chat-content').innerHTML += ` <div class="message-container z"><div class="message"><b>z</b><br>???</div></div>`
      setTimeout(() => {
        // show first user
        lista =document.getElementById('chat-list');
        jv = lista.getElementsByTagName('a')[1];
        jv.classList.remove("hidden");
        jv.classList.add("show");
        setTimeout(() => {
          document.getElementById('chat-content').innerHTML = `<div id="chat-messages"></div>`;
          },1000)
        },1500);
    },1500);
  } else {
    document.getElementById('error-message').textContent = 'Please provide correct credentials.';
    // Perform login or redirect to another page
  }
});