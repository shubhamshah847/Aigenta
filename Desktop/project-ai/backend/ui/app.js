const fileInput = document.querySelector('#fileInput');
const conversation = document.querySelector('#conversation');
const welcome = document.querySelector('#welcome');
const messages = document.querySelector('#messages');
const messageInput = document.querySelector('#messageInput');
const sendButton = document.querySelector('#sendButton');
const authOverlay = document.querySelector('#authOverlay');
const loginForm = document.querySelector('#loginForm');
const authError = document.querySelector('#authError');
const authSubmitLabel = document.querySelector('#authSubmitLabel');
const authSwitchPrompt = document.querySelector('#authSwitchPrompt');
const switchAuthModeButton = document.querySelector('#switchAuthMode');
const accountName = document.querySelector('#accountName');
const accountStatus = document.querySelector('#accountStatus');
const accountAvatar = document.querySelector('#accountAvatar');
const uploadButton = document.querySelector('#headerUpload');
const dropzone = document.querySelector('#dropzone');
const sidebarDocumentEmpty = document.querySelector('#sidebarDocumentEmpty');
const sidebarDocument = document.querySelector('#sidebarDocument');
const sidebarFileName = document.querySelector('#sidebarFileName');
const composerFileName = document.querySelector('#composerFileName');

let activeFileName = '';
let isBusy = false;
let authMode = 'login';
let toastTimer;

const assistantIcon = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.5 14 9l5.5 2-5.5 2-2 5.5-2-5.5L4.5 11 10 9l2-5.5Z" fill="currentColor"/><path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" fill="currentColor"/></svg>';

function showToast(message) {
  const toast = document.querySelector('#toast');
  toast.textContent = message;
  toast.classList.remove('hidden');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.add('hidden'), 4200);
}

function getRequestError(error, fallback) {
  if (error instanceof TypeError) {
    return 'Could not reach the backend. Start the server and open Aigenta from its address.';
  }
  return error.message || fallback;
}

function openAuth() {
  authOverlay.classList.remove('hidden');
  authError.classList.add('hidden');
  window.setTimeout(() => document.querySelector('#emailInput').focus(), 30);
}

function closeAuth() {
  authOverlay.classList.add('hidden');
}

function setAuthMode(mode) {
  authMode = mode;
  const isRegister = mode === 'register';
  const nameInput = document.querySelector('#nameInput');
  const phoneInput = document.querySelector('#phoneInput');
  document.querySelector('#nameField').classList.toggle('hidden', !isRegister);
  document.querySelector('#phoneField').classList.toggle('hidden', !isRegister);
  nameInput.disabled = !isRegister;
  nameInput.required = isRegister;
  phoneInput.disabled = !isRegister;
  phoneInput.required = isRegister;
  document.querySelector('#authEyebrow').textContent = isRegister ? 'CREATE YOUR ACCOUNT' : 'WELCOME BACK';
  document.querySelector('#authTitle').textContent = isRegister ? 'Create your account' : 'Sign in to Aigenta';
  document.querySelector('#authDescription').textContent = isRegister
    ? 'Create an account to start a private conversation with your PDFs.'
    : 'Sign in to upload a PDF and start a private conversation with it.';
  document.querySelector('#passwordInput').autocomplete = isRegister ? 'new-password' : 'current-password';
  authSubmitLabel.textContent = isRegister ? 'Create account' : 'Sign in';
  authSwitchPrompt.textContent = isRegister ? 'Already have an account?' : 'New to Aigenta?';
  switchAuthModeButton.textContent = isRegister ? 'Sign in' : 'Create account';
  authError.classList.add('hidden');
}

function setBusy(busy) {
  isBusy = busy;
  messageInput.disabled = busy;
  sendButton.disabled = busy || !messageInput.value.trim();
  uploadButton.disabled = busy;
}

function parseErrorMessage(body, fallback) {
  try {
    const data = JSON.parse(body);
    if (typeof data.message === 'string') return data.message;
  } catch {
    if (body && body.trim()) return body.trim();
  }
  return fallback;
}

function markAuthenticated(label) {
  const name = label || 'Signed in';
  accountName.textContent = name;
  accountStatus.textContent = 'Account connected';
  accountAvatar.textContent = name.trim().charAt(0).toUpperCase() || 'U';
  closeAuth();
}

async function checkSession() {
  try {
    const response = await fetch('/user-query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ message: '' })
    });
    if (response.status === 401) {
      openAuth();
      return;
    }
    if (response.status === 404) {
      showToast('This page is not connected to the backend. Open Aigenta from the backend server address.');
      return;
    }
    if (response.status !== 400) return;
    // The endpoint rejects this empty message after authentication succeeds.
    const body = await response.text();
    if (/invalid message/i.test(body)) markAuthenticated('Signed in');
  } catch (error) {
    showToast(getRequestError(error, 'Could not check the backend connection.'));
  }
}

function setActiveDocument(name) {
  activeFileName = name;
  sidebarDocumentEmpty.classList.toggle('hidden', Boolean(name));
  sidebarDocument.classList.toggle('hidden', !name);
  sidebarFileName.textContent = name || '';
  composerFileName.textContent = name ? name : 'Attach PDF';
  document.querySelector('#composerAttach').classList.toggle('document-attached', Boolean(name));
}

function showConversation() {
  welcome.classList.add('hidden');
  messages.classList.remove('hidden');
}

function resetConversation() {
  messages.replaceChildren();
  messages.classList.add('hidden');
  welcome.classList.remove('hidden');
  messageInput.value = '';
  resizeInput();
  sendButton.disabled = true;
  conversation.scrollTop = 0;
}

function addMessage(role, text) {
  showConversation();
  const message = document.createElement('article');
  message.className = `message ${role}`;
  if (role === 'assistant') {
    const avatar = document.createElement('span');
    avatar.className = 'message-avatar';
    avatar.innerHTML = assistantIcon;
    message.append(avatar);
  }

  const body = document.createElement('div');
  body.className = 'message-body';
  const label = document.createElement('p');
  label.className = 'message-label';
  label.textContent = role === 'assistant' ? 'Aigenta' : 'You';
  const content = document.createElement('div');
  content.className = 'message-content';
  if (role === 'assistant' && window.marked && window.DOMPurify) {
    const markdown = window.marked.parse(text, { breaks: true });
    content.innerHTML = window.DOMPurify.sanitize(markdown, { FORBID_TAGS: ['img'] });
    content.classList.add('markdown-content');
  } else {
    content.textContent = text;
  }
  body.append(label, content);
  message.append(body);
  messages.append(message);
  conversation.scrollTop = conversation.scrollHeight;
  return message;
}

function addThinking(label, steps) {
  showConversation();
  const message = document.createElement('article');
  message.className = 'message assistant';
  const avatar = document.createElement('span');
  avatar.className = 'message-avatar';
  avatar.innerHTML = assistantIcon;
  const body = document.createElement('div');
  body.className = 'message-body';
  const title = document.createElement('p');
  title.className = 'message-label';
  title.textContent = 'Aigenta';
  const card = document.createElement('div');
  card.className = 'thinking-card';
  const heading = document.createElement('div');
  heading.className = 'thinking-head';
  const orb = document.createElement('span');
  orb.className = 'thinking-orb';
  const headingText = document.createElement('span');
  headingText.textContent = label;
  heading.append(orb, headingText);
  const stepRows = steps.map((step, index) => {
    const row = document.createElement('div');
    row.className = `thinking-step${index === 0 ? ' active' : ''}`;
    row.dataset.step = String(index);
    const indicator = document.createElement('span');
    indicator.className = 'step-indicator';
    const text = document.createElement('span');
    text.textContent = step;
    row.append(indicator, text);
    return row;
  });
  card.append(heading, ...stepRows);
  body.append(title, card);
  message.append(avatar, body);
  messages.append(message);
  conversation.scrollTop = conversation.scrollHeight;
  return {
    message,
    setStep(index) {
      stepRows.forEach((row, rowIndex) => {
        row.classList.toggle('active', rowIndex === index);
        row.classList.toggle('done', rowIndex < index);
      });
    },
    finish() {
      message.remove();
    }
  };
}

function animateSteps(indicator, count, intervalMs) {
  let step = 0;
  const timer = window.setInterval(() => {
    step = Math.min(step + 1, count - 1);
    indicator.setStep(step);
    if (step === count - 1) window.clearInterval(timer);
  }, intervalMs);
  return () => window.clearInterval(timer);
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

async function uploadPdf(file) {
  if (!file || isBusy) return;
  if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
    showToast('Choose a PDF file to upload.');
    return;
  }
  setBusy(true);
  const indicator = addThinking('Getting your PDF ready', [
    'Uploading your document',
    'Extracting and preparing its text',
    'Creating searchable document vectors',
    'Saving your document index'
  ]);
  const stopAnimation = animateSteps(indicator, 4, 1900);
  const formData = new FormData();
  formData.append('pdf', file);

  try {
    const response = await fetch('/upload-pdf', {
      method: 'POST',
      credentials: 'same-origin',
      body: formData
    });
    const body = await response.text();
    if (response.status === 401) {
      indicator.finish();
      openAuth();
      return;
    }
    if (!response.ok) throw new Error(parseErrorMessage(body, 'Could not upload this PDF.'));
    stopAnimation();
    indicator.setStep(4);
    indicator.finish();
    setActiveDocument(file.name);
    addMessage('assistant', `Your PDF is ready. I’ve added ${file.name} to this workspace. What would you like to know about it?`);
    showToast(`${file.name} uploaded · ${formatBytes(file.size)}`);
  } catch (error) {
    indicator.finish();
    showToast(getRequestError(error, 'Could not upload this PDF. Please try again.'));
  } finally {
    stopAnimation();
    fileInput.value = '';
    setBusy(false);
    updateSendButton();
  }
}

async function sendMessage(text) {
  const message = text.trim();
  if (!message || isBusy) return;
  if (!activeFileName) {
    showToast('Add a PDF first, then ask a question about it.');
    return;
  }
  addMessage('user', message);
  messageInput.value = '';
  resizeInput();
  setBusy(true);
  const indicator = addThinking('Looking through your document', [
    'Finding relevant passages',
    'Connecting details from your PDF',
    'Writing a grounded answer'
  ]);
  const stopAnimation = animateSteps(indicator, 3, 1700);

  try {
    const response = await fetch('/user-query', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ message })
    });
    const body = await response.text();
    if (response.status === 401) {
      indicator.finish();
      openAuth();
      addMessage('assistant', 'Your session has expired. Sign in again to continue.');
      return;
    }
    if (!response.ok) throw new Error(parseErrorMessage(body, 'I could not answer that right now.'));
    stopAnimation();
    indicator.setStep(3);
    indicator.finish();
    addMessage('assistant', body || 'I could not find a response for that question.');
  } catch (error) {
    indicator.finish();
    addMessage('assistant', getRequestError(error, 'Something went wrong while getting an answer. Please try again.'));
  } finally {
    stopAnimation();
    setBusy(false);
    updateSendButton();
    messageInput.focus();
  }
}

function updateSendButton() {
  sendButton.disabled = isBusy || !messageInput.value.trim();
}

function resizeInput() {
  messageInput.style.height = 'auto';
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 150)}px`;
}

function choosePdf() {
  fileInput.click();
}

document.querySelector('#dropzone').addEventListener('click', choosePdf);
uploadButton.addEventListener('click', choosePdf);
document.querySelector('#composerAttach').addEventListener('click', choosePdf);
fileInput.addEventListener('change', () => uploadPdf(fileInput.files[0]));
document.querySelector('#removeDocument').addEventListener('click', () => {
  setActiveDocument('');
  resetConversation();
  showToast('Document removed from this chat. Upload a PDF to start again.');
});
document.querySelector('#newChat').addEventListener('click', resetConversation);
document.querySelector('#sendButton').addEventListener('click', () => sendMessage(messageInput.value));
messageInput.addEventListener('input', () => {
  resizeInput();
  updateSendButton();
});
messageInput.addEventListener('keydown', (event) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    sendMessage(messageInput.value);
  }
});
document.querySelectorAll('.suggestion-card').forEach((button) => {
  button.addEventListener('click', () => {
    if (!activeFileName) {
      showToast('Add a PDF first, then choose a suggested question.');
      return;
    }
    sendMessage(button.dataset.prompt);
  });
});

loginForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  authError.classList.add('hidden');
  const submit = document.querySelector('#loginSubmit');
  const isRegister = authMode === 'register';
  submit.disabled = true;
  switchAuthModeButton.disabled = true;
  authSubmitLabel.textContent = isRegister ? 'Creating account…' : 'Signing in…';
  try {
    const credentials = {
      email: document.querySelector('#emailInput').value.trim(),
      password: document.querySelector('#passwordInput').value
    };
    if (isRegister) {
      credentials.name = document.querySelector('#nameInput').value.trim();
      credentials.phone = document.querySelector('#phoneInput').value.trim();
    }
    const response = await fetch(`/auth/user/${isRegister ? 'register' : 'login'}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(credentials)
    });
    const body = await response.text();
    if (!response.ok) {
      const fallback = isRegister ? 'Account creation failed. Check your details and try again.' : 'Sign in failed. Check your details and try again.';
      throw new Error(parseErrorMessage(body, fallback));
    }
    markAuthenticated(isRegister ? credentials.name : credentials.email);
    showToast(isRegister ? 'Your account is ready.' : 'You’re signed in and ready to go.');
  } catch (error) {
    authError.textContent = getRequestError(error, 'Could not sign in. Please try again.');
    authError.classList.remove('hidden');
  } finally {
    submit.disabled = false;
    switchAuthModeButton.disabled = false;
    authSubmitLabel.textContent = isRegister ? 'Create account' : 'Sign in';
  }
});

switchAuthModeButton.addEventListener('click', () => {
  setAuthMode(authMode === 'login' ? 'register' : 'login');
});

document.querySelector('#accountButton').addEventListener('click', () => {
  if (authOverlay.classList.contains('hidden')) openAuth();
  else closeAuth();
});
document.querySelector('#closeAuth').addEventListener('click', closeAuth);
authOverlay.addEventListener('click', (event) => {
  if (event.target === authOverlay) closeAuth();
});
document.addEventListener('keydown', (event) => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault();
    resetConversation();
    messageInput.focus();
  }
  if (event.key === 'Escape') closeAuth();
});

const sidebar = document.querySelector('#sidebar');
const mobileBackdrop = document.querySelector('#mobileBackdrop');
const sidebarToggle = document.querySelector('#openSidebar');
const isMobileSidebar = () => window.matchMedia('(max-width: 760px)').matches;
let wasMobileSidebar = isMobileSidebar();
function sidebarIsOpen() {
  return isMobileSidebar() ? sidebar.classList.contains('open') : !sidebar.classList.contains('collapsed');
}
function updateSidebarToggle() {
  const isOpen = sidebarIsOpen();
  sidebarToggle.setAttribute('aria-expanded', String(isOpen));
  sidebarToggle.setAttribute('aria-label', `${isOpen ? 'Hide' : 'Show'} left navigation`);
}
function toggleSidebar(open) {
  if (isMobileSidebar()) {
    sidebar.classList.toggle('open', open);
    mobileBackdrop.classList.toggle('hidden', !open);
  } else {
    sidebar.classList.toggle('collapsed', !open);
    mobileBackdrop.classList.add('hidden');
  }
  updateSidebarToggle();
}
sidebarToggle.addEventListener('click', () => toggleSidebar(!sidebarIsOpen()));
document.querySelector('#closeSidebar').addEventListener('click', () => toggleSidebar(false));
mobileBackdrop.addEventListener('click', () => toggleSidebar(false));
window.addEventListener('resize', () => {
  const isMobile = isMobileSidebar();
  if (isMobile !== wasMobileSidebar) {
    sidebar.classList.remove('open', 'collapsed');
    mobileBackdrop.classList.add('hidden');
    wasMobileSidebar = isMobile;
  }
  updateSidebarToggle();
});
updateSidebarToggle();

['dragenter', 'dragover'].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.add('dragover');
  });
});
['dragleave', 'drop'].forEach((eventName) => {
  dropzone.addEventListener(eventName, (event) => {
    event.preventDefault();
    dropzone.classList.remove('dragover');
  });
});
dropzone.addEventListener('drop', (event) => uploadPdf(event.dataTransfer.files[0]));

checkSession();
