// Check if user is logged in
function checkAuth() {
  const user = JSON.parse(localStorage.getItem("user"))

  if (!user) {
    window.location.href = "login.html"
    return null
  }

  return user
}

const currentUser = checkAuth()

// Initialize page
document.addEventListener("DOMContentLoaded", () => {
  initHeader()
  initProfile()
  loadUserOrders()
})

// Header functionality
function initHeader() {
  const header = document.getElementById("header")

  window.addEventListener("scroll", () => {
    if (window.scrollY > 100) {
      header.classList.add("scrolled")
    } else {
      header.classList.remove("scrolled")
    }
  })

  const hamburger = document.getElementById("hamburger")
  const nav = document.getElementById("nav")

  hamburger.addEventListener("click", () => {
    nav.classList.toggle("active")
  })
}

// Profile menu
function initProfile() {
  const profileBtn = document.getElementById("profileBtn")
  const profileMenu = document.getElementById("profileMenu")

  if (currentUser) {
    document.getElementById("profileName").textContent = currentUser.name
    document.getElementById("profileEmail").textContent = currentUser.email

    let profileLinksHTML = ""

    // Add dashboard link for admin and supervisor
    if (currentUser.role === "admin" || currentUser.role === "supervisor") {
      profileLinksHTML += `
        <a href="dashboard.html" class="profile-link">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="3" width="7" height="7"></rect>
            <rect x="14" y="3" width="7" height="7"></rect>
            <rect x="14" y="14" width="7" height="7"></rect>
            <rect x="3" y="14" width="7" height="7"></rect>
          </svg>
          Dashboard
        </a>
      `
    }

    profileLinksHTML += `
      <a href="orders.html" class="profile-link">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path>
          <polyline points="7 10 12 15 17 10"></polyline>
          <line x1="12" y1="15" x2="12" y2="3"></line>
        </svg>
        Mis Pedidos
      </a>
      <a href="#" class="profile-link" onclick="logout()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
          <polyline points="16 17 21 12 16 7"></polyline>
          <line x1="21" y1="12" x2="9" y2="12"></line>
        </svg>
        Cerrar Sesión
      </a>
    `

    document.getElementById("profileLinks").innerHTML = profileLinksHTML
  }

  profileBtn.addEventListener("click", (e) => {
    e.stopPropagation()
    profileMenu.classList.toggle("active")
  })

  document.addEventListener("click", () => {
    profileMenu.classList.remove("active")
  })
}

// Load user orders
function loadUserOrders() {
  const container = document.getElementById("ordersContainer")
  const orders = JSON.parse(localStorage.getItem("orders")) || []

  // Filter orders for current user
  const userOrders = orders.filter((order) => order.email === currentUser.email)

  if (userOrders.length === 0) {
    container.innerHTML = `
      <div class="empty-orders">
        <svg width="80" height="80" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"></path>
          <line x1="3" y1="6" x2="21" y2="6"></line>
          <path d="M16 10a4 4 0 0 1-8 0"></path>
        </svg>
        <h3>No tienes pedidos</h3>
        <p>Cuando realices un pedido, aparecerá aquí</p>
        <a href="index.html#catalogo" class="btn btn-primary">Explorar Productos</a>
      </div>
    `
    return
  }

  // Sort orders by date (newest first)
  userOrders.sort((a, b) => new Date(b.date) - new Date(a.date))

  container.innerHTML = userOrders
    .map((order) => {
      const orderDate = new Date(order.date)
      const deliveryDate = new Date(orderDate)
      deliveryDate.setDate(deliveryDate.getDate() + order.deliveryDays)

      const today = new Date()
      const daysUntilDelivery = Math.ceil((deliveryDate - today) / (1000 * 60 * 60 * 24))

      let deliveryText = ""
      if (order.status === "completado") {
        deliveryText = "Entregado"
      } else if (order.status === "inactivo") {
        deliveryText = "Cancelado"
      } else if (daysUntilDelivery <= 0) {
        deliveryText = "Entrega hoy"
      } else if (daysUntilDelivery === 1) {
        deliveryText = "Entrega mañana"
      } else {
        deliveryText = `En ${daysUntilDelivery} días`
      }

      return `
        <div class="order-card">
          <div class="order-header">
            <div>
              <div class="order-id">${order.id}</div>
              <div class="order-date">Pedido el ${orderDate.toLocaleDateString("es-ES", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}</div>
            </div>
            <div class="order-status">
              <span class="status-badge ${order.status}">${order.status}</span>
              <div class="order-total">$${order.total.toFixed(2)}</div>
            </div>
          </div>

          <div class="order-body">
            <div class="order-products">
              <h4>Productos:</h4>
              <p>${order.products}</p>
            </div>

            <div class="progress-bar">
              <div class="progress-fill ${order.status}"></div>
            </div>
          </div>

          <div class="order-footer">
            <div class="delivery-info">
              <div class="delivery-icon">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <rect x="1" y="3" width="15" height="13"></rect>
                  <polygon points="16 8 20 8 23 11 23 16 16 16 16 8"></polygon>
                  <circle cx="5.5" cy="18.5" r="2.5"></circle>
                  <circle cx="18.5" cy="18.5" r="2.5"></circle>
                </svg>
              </div>
              <div class="delivery-text">
                <h5>Estado de Entrega</h5>
                <p>${deliveryText}</p>
              </div>
            </div>

            ${
              order.status === "procesando"
                ? `
              <div class="delivery-estimate">
                <p class="estimate-label">Fecha estimada de entrega</p>
                <p class="estimate-date">${deliveryDate.toLocaleDateString("es-ES", {
                  day: "numeric",
                  month: "long",
                })}</p>
              </div>
            `
                : ""
            }
          </div>
        </div>
      `
    })
    .join("")
}

// Logout
function logout() {
  localStorage.removeItem("user")
  showToast("Sesión cerrada exitosamente")
  setTimeout(() => {
    window.location.href = "login.html"
  }, 1000)
}

// Toast notification
function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer")
  const toast = document.createElement("div")
  toast.className = "toast"
  toast.innerHTML = `
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
      ${
        type === "success"
          ? '<path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>'
          : '<circle cx="12" cy="12" r="10"></circle><line x1="15" y1="9" x2="9" y2="15"></line><line x1="9" y1="9" x2="15" y2="15"></line>'
      }
    </svg>
    <span>${message}</span>
  `

  container.appendChild(toast)

  setTimeout(() => {
    toast.style.animation = "slideOutRight 0.3s ease"
    setTimeout(() => toast.remove(), 300)
  }, 3000)
}
