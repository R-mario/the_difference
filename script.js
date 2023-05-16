// Fetch the chats from the JSON file
async function fetchChats() {
  try {
    const response = await fetch('chats.json');
    const chats = await response.json();
    return chats;
  } catch (error) {
    console.error('Error fetching chats:', error);
    return [];
  }
}

// Load a chat conversation based on the chat index
async function loadChat(chatIndex) {
  const chats = await fetchChats();
  const chatMessages = chats[chatIndex - 1];
  const chatMessagesContainer = document.getElementById('chat-messages');
  chatMessagesContainer.innerHTML = '';

  let delay = 0; // Initial delay
  chatMessages.forEach((message, index) => {

    // console.log(message.delay);
    if (message.delay !== undefined){
        delay += message.delay;
      } else {
          delay += getRandomNormal(message.message);
        }
    setTimeout(() => {
      const messageElement = document.createElement('div');
      messageElement.classList.add('message-container');
      messageElement.classList.add(message.sender);
      console.log()
      if (!(["self","admin"].includes(message.sender))){
        messageElement.innerHTML = `
          <div class="message">${message.sender}: ${message.message}</div>
        `;
      } else {
        messageElement.innerHTML = `
          <div class="message">${message.message}</div>
        `;
      }
      chatMessagesContainer.appendChild(messageElement);

      chatMessagesContainer.scrollTop = chatMessagesContainer.scrollHeight;
    }, delay);
  });
}

// Generate a random time between min and max values
function getRandomTime(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

// Generate a random normal waiting time given text length
function getRandomNormal(text) {
  let words_per_second = 1.5
  let mean = (1.5 + text.split(' ').length)*(1/words_per_second)*1000;
  let sd = mean/10;
  let u = 0, v = 0;
  while (u === 0) u = Math.random(); // Ensuring 0 < u < 1
  while (v === 0) v = Math.random(); // Ensuring 0 < v < 1
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  const randomValue = mean + z * sd;
  console.log(`${text}, ${randomValue}`);
  return Math.round(randomValue);
}


// Toggle between light and dark themes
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

// Initial chat load (change chat index as needed)
loadChat(1);