const DEFAULT_PRODUCT_IMAGE = "https://placehold.co/120x120?text=Producto"

function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer")
  const toast = document.createElement("div")
  toast.className = `toast ${type}`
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

// Global error handlers to surface runtime problems (helpful when server returns 5xx)
window.addEventListener("error", (e) => {
  try {
    console.error("Unhandled error:", e.error || e.message || e)
    showToast(`Error en la aplicación: ${e.message || "Ver consola"}`, "error")
  } catch (err) {
    // swallow
    console.error(err)
  }
})

window.addEventListener("unhandledrejection", (ev) => {
  try {
    console.error("Unhandled rejection:", ev.reason)
    const msg = (ev.reason && ev.reason.message) || String(ev.reason)
    showToast(`Promesa rechazada: ${msg}`, "error")
  } catch (err) {
    console.error(err)
  }
})

function isPrivateIp(hostname) {
  if (!hostname) return false
  if (hostname === "::1") return true
  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(hostname)) return false
  if (hostname.startsWith("10.") || hostname.startsWith("192.168.")) return true
  const [, secondOctet = "0"] = hostname.split(".")
  const second = Number.parseInt(secondOctet, 10)
  return hostname.startsWith("172.") && second >= 16 && second <= 31
}

const REMOTE_API_BASE_URL = "http://127.0.0.1:3000"

function getApiBaseUrl() {
  if (typeof window.__API_BASE_URL__ === "string" && window.__API_BASE_URL__.trim()) {
    return window.__API_BASE_URL__.trim().replace(/\/$/, "")
  }

  return REMOTE_API_BASE_URL
}

const API_BASE_URL = getApiBaseUrl()

const ENDPOINTS = {
  dashboardOverview: `${API_BASE_URL}/dashboard/overview`,
  products: `${API_BASE_URL}/products`,
  supervisor: {
    products: `${API_BASE_URL}/supervisor/products/list`,
    promotions: {
      list: `${API_BASE_URL}/supervisor/promotions`,
      create: `${API_BASE_URL}/supervisor/promotions`,
      update: (productId) => `${API_BASE_URL}/supervisor/promotions/${productId}`,
      remove: (productId) => `${API_BASE_URL}/supervisor/promotions/${productId}`,
    },
    discountCodes: {
      list: `${API_BASE_URL}/supervisor/discount_codes/get_codes`,
      create: `${API_BASE_URL}/supervisor/discount_codes/create`,
      update: (id) => `${API_BASE_URL}/supervisor/discount_codes/update/${id}`,
      delete: (id) => `${API_BASE_URL}/supervisor/discount_codes/delete/${id}`,
    },
  },
  register: API_BASE_URL + "/register",
  assignAdmin: `${API_BASE_URL}/admin/asignAdmin`,
  assignSupervisor: `${API_BASE_URL}/admin/asignSupervisor`,
  users: (query = "") => `${API_BASE_URL}/admin/users${query}`,
  deleteOrder: (orderId) => `${API_BASE_URL}/supervisor/deleteOrder/${orderId}`,
  addProduct: `${API_BASE_URL}/supervisor/add_product`,
  updateProduct: (id) => `${API_BASE_URL}/supervisor/update_product/${id}`,
  deleteProduct: (id) => `${API_BASE_URL}/supervisor/delete_product/${id}`,
  removeStaff: `${API_BASE_URL}/admin/removeStaff`,
  updateUser: `${API_BASE_URL}/admin/updateUser`,
}

const authToken = localStorage.getItem("authToken")

function checkAuth() {
  const user = JSON.parse(localStorage.getItem("user"))

  if (!user || !authToken) {
    window.location.href = "login.html"
    return null
  }

  const role = String(user.role || "").toLowerCase()
  if (role === "supervisor") {
    window.location.href = "dashboard_supervisor.html"
    return null
  }

  if (role !== "admin") {
    window.location.href = "index.html"
    return null
  }

  return { ...user, role }
}

const currentUser = checkAuth()

const state = {
  totals: {
    sales: 0,
    orders: 0,
    customers: 0,
    products: 0,
  },
  orders: [],
  recentOrders: [],
  products: {
    analytics: [],
    topSelling: [],
    topViewed: [],
  },
  inventory: [],
  promotions: [],
  customers: {
    list: [],
    metrics: {
      active: 0,
      newThisMonth: 0,
      returning: 0,
    },
  },
  staff: [],
}

let isFetchingDashboard = false
let currentOrderFilter = "all"
let currentOrderSearch = ""
let currentInventorySearch = ""
let currentInventoryCategory = ""
let isSubmittingProduct = false
let addProductModalElement = null
let editProductModalElement = null
let addProductFormElement = null
let editProductFormElement = null
let addProductFamiliasSelect = null
let editProductFamiliasSelect = null
let editProductGeneroSelect = null
let editProductImageInput = null
let addProductPreviewImage = null
let addProductPreviewFamilies = null
let editProductPreviewImage = null
let editProductPreviewFamilies = null
let addProductImageFallbackDataURL = null
let editProductImageFallbackDataURL = null

const PROMOTION_BADGE_COLORS = {
  gold: "#d4af37",
  red: "#dc2626",
  green: "#2d5016",
  blue: "#2563eb",
  black: "#111827",
}

const LEGACY_PROMOTION_ENDPOINTS = {
  list: `${API_BASE_URL}/promotions/promotions`,
  create: `${API_BASE_URL}/promotions/create_promotion`,
  update: `${API_BASE_URL}/promotions/update_promotion`,
  remove: `${API_BASE_URL}/promotions/remove_promotion`,
}

const promotionsState = {
  list: [],
  elements: null,
  isSubmitting: false,
  currentMode: "create",
  editingProductId: null,
  discountMode: "price",
  currentBasePrice: 0,
  backendMode: "modern",
  legacyNoticeShown: false,
  currentFilter: "all",
}

function canManageInventory() {
  if (!currentUser) return false
  return currentUser.role === "admin" || currentUser.role === "supervisor"
}

function formatCurrency(value) {
  const numberValue = Number(value) || 0
  return new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(
    numberValue,
  )
}

function formatDate(value) {
  if (!value) return "N/D"
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return "N/D"
  return date.toLocaleDateString("es-CO", { year: "numeric", month: "short", day: "numeric" })
}

async function requestJSON(url, options = {}) {
  try {
    const config = {
      method: options.method || "GET",
      headers: new Headers(options.headers || {}),
    }

    // Asegurar que siempre enviamos y recibimos JSON cuando no es FormData
    if (!config.headers.has("Content-Type") && options.body !== undefined && !(options.body instanceof FormData)) {
      config.headers.set("Content-Type", "application/json")
    }
    if (!config.headers.has("Accept")) {
      config.headers.set("Accept", "application/json")
    }

    // Añadir token de autenticación si existe
    if (authToken && !config.headers.has("Authorization")) {
      config.headers.set("Authorization", `Bearer ${authToken}`)
    }

    // Procesar el body según el tipo de contenido
    if (options.body !== undefined) {
      if (options.body instanceof FormData) {
        config.body = options.body
      } else if (config.headers.get("Content-Type") === "application/json") {
        // If caller already passed a string, use it as-is to avoid double-stringify
        config.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body)
      } else {
        config.body = options.body
      }
    }

    console.log('Making request to:', url, 'with options:', {
      ...config,
      headers: Array.from(config.headers.entries()),
      body: config.body instanceof FormData ? '[FormData]' 
        : typeof config.body === 'string' && config.headers.get("Content-Type") === "application/json" 
          ? JSON.parse(config.body)
          : config.body
    })

    const response = await fetch(url, config)
    const contentType = response.headers.get("content-type")
    
    // Intentar parsear la respuesta como JSON si el servidor indica que es JSON
    let data = null
    if (contentType && contentType.includes("application/json")) {
      const text = await response.text()
      try {
        data = text ? JSON.parse(text) : null
      } catch (err) {
        console.error('Error parsing JSON response:', err)
        data = null
      }
    }

    if (!response.ok) {
      const errorMessage = (data && (data.error || data.message)) || `Error ${response.status}: ${response.statusText}`
      const error = new Error(errorMessage)
      error.status = response.status
      error.payload = data
      throw error
    }

    return data || {}
  } catch (error) {
    console.error(`Error en petición a ${url}:`, error)
    throw error
  }
}

function parseFamilias(value) {
  if (!value) return []
  if (Array.isArray(value)) {
    return value.map((item) => item && item.toString().trim()).filter(Boolean)
  }
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) return []
    if (/^\{.*\}$/.test(trimmed)) {
      return trimmed
        .slice(1, -1)
        .split(",")
        .map((item) => item.trim().replace(/^"(.*)"$/, "$1"))
        .filter(Boolean)
    }
    try {
      const parsed = JSON.parse(trimmed)
      if (Array.isArray(parsed)) {
        return parsed.map((item) => item && item.toString().trim()).filter(Boolean)
      }
    } catch (err) {
      // ignore parsing errors
    }
    return trimmed
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return []
}

function normalizeInventoryProduct(item) {
  const generoRaw = item.genero || item.category || "unisex"
  return {
    id: item.id,
    name: item.name || item.title || item.nombre || item.product_name || "Producto sin nombre",
    description: item.description || item.desc || item.descripcion || "Sin descripción disponible.",
    genero: normalizeGenero(generoRaw),
    generoRaw: generoRaw.toString().trim().toLowerCase(),
    familias: parseFamilias(item.familias || item.family || item.familia),
    price: Number(item.price || item.amount || item.price_cop) || 0,
    imageUrl: item.image_url || item.image || item.imageUrl || DEFAULT_PRODUCT_IMAGE,
    createdAt: item.created_at ? new Date(item.created_at).toISOString() : null,
  }
}

function normalizeSummaryProduct(item) {
  if (!item) return { name: "Producto sin nombre", price: 0, imageUrl: DEFAULT_PRODUCT_IMAGE }
  const name = item.name || item.title || item.nombre || item.product_name || item.product || "Producto sin nombre"
  const price = Number(item.price || item.price_cop || item.amount || 0) || 0
  const imageUrl = item.imageUrl || item.image_url || item.image || item.picture || DEFAULT_PRODUCT_IMAGE
  return { ...item, name, price, imageUrl }
}

function setMultiSelectValues(selectElement, values) {
  if (!selectElement) return
  const normalized = new Set(values.map((value) => value.toString().toLowerCase()))
  Array.from(selectElement.options).forEach((option) => {
    option.selected = normalized.has(option.value.toLowerCase())
  })
}

function renderFamilyChipsHTML(families, emptyLabel = "Sin familias") {
  if (!families || !families.length) {
    return `<span class="chip chip--empty">${emptyLabel}</span>`
  }
  return families.map((family) => `<span class="chip">${normalizeFamilyLabel(family)}</span>`).join("")
}

function renderFamilyChips(container, families, emptyLabel = "Sin familias") {
  if (!container) return
  container.innerHTML = renderFamilyChipsHTML(families, emptyLabel)
}

function updatePreviewImageFromSource(imgElement, source, fallbackUrl = DEFAULT_PRODUCT_IMAGE) {
  if (!imgElement) return

  if (source instanceof File) {
    const reader = new FileReader()
    reader.onload = () => {
      imgElement.src = reader.result
      imgElement.dataset.imageData = reader.result
    }
    reader.readAsDataURL(source)
  } else if (typeof source === "string" && source) {
    imgElement.src = source
  } else {
    imgElement.src = fallbackUrl
  }
}

// Convert dataURL (base64) to a Blob so it can be appended to FormData when input.files is not settable
function dataURLToBlob(dataURL) {
  if (!dataURL || typeof dataURL !== "string") return null
  const parts = dataURL.split(",")
  const meta = parts[0] || ""
  const base64 = parts[1] || ""
  const matches = meta.match(/:(.*?);/)
  const mime = (matches && matches[1]) || "image/png"
  const binary = atob(base64)
  const len = binary.length
  const arr = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    arr[i] = binary.charCodeAt(i)
  }
  return new Blob([arr], { type: mime })
}

function resetProductPreview(mode, product = null) {
  if (mode === "add") {
    updatePreviewImageFromSource(addProductPreviewImage, null, DEFAULT_PRODUCT_IMAGE)
    renderFamilyChips(addProductPreviewFamilies, [], "Sin familias seleccionadas")
    if (addProductFamiliasSelect) {
      Array.from(addProductFamiliasSelect.options).forEach((option) => (option.selected = false))
    }
  } else if (mode === "edit") {
    const fallback = product?.imageUrl || DEFAULT_PRODUCT_IMAGE
    if (editProductPreviewImage) {
      editProductPreviewImage.dataset.original = fallback
    }
    updatePreviewImageFromSource(editProductPreviewImage, product?.imageUrl || fallback, fallback)
    renderFamilyChips(editProductPreviewFamilies, product?.familias || [], "Sin familias seleccionadas")
    if (!product && editProductFamiliasSelect) {
      Array.from(editProductFamiliasSelect.options).forEach((option) => (option.selected = false))
    }
  }
}

async function loadDashboard(showFeedback = true) {
  if (isFetchingDashboard) return
  isFetchingDashboard = true

  try {
    const data = await requestJSON(ENDPOINTS.dashboardOverview)

    const analyticsCustomersList = data.customers?.list || []
    const analyticsCustomersByKey = new Map()
    analyticsCustomersList.forEach((customer) => {
      if (customer && customer.id !== undefined && customer.id !== null) {
        analyticsCustomersByKey.set(`id:${customer.id}`, customer)
      }
      if (customer?.email) {
        analyticsCustomersByKey.set(`email:${customer.email.toLowerCase()}`, customer)
      }
    })

    const analyticsStaffList = data.staff || []
    const analyticsStaffByKey = new Map()
    analyticsStaffList.forEach((member) => {
      if (member && member.id !== undefined && member.id !== null) {
        analyticsStaffByKey.set(`id:${member.id}`, member)
      }
      if (member?.email) {
        analyticsStaffByKey.set(`email:${member.email.toLowerCase()}`, member)
      }
    })

    state.totals = data.totals || state.totals
    state.orders = data.orders?.list || []
    state.recentOrders = data.orders?.recent || []
    state.products = { ...state.products, ...(data.products || {}) }
    state.customers = {
      list: analyticsCustomersList,
      metrics: data.customers?.metrics || state.customers.metrics,
    }
    state.staff = analyticsStaffList

    try {
      const [rawCustomers, rawStaff] = await Promise.all([
        requestJSON(ENDPOINTS.users("?excludeRoles=admin,supervisor")),
        requestJSON(ENDPOINTS.users("?roles=admin,supervisor&includeCurrent=true")),
      ])

      const enrichedCustomers = rawCustomers.map((customer) => {
        const analytics =
          analyticsCustomersByKey.get(`id:${customer.id}`) ||
          analyticsCustomersByKey.get(`email:${(customer.email || "").toLowerCase()}`) ||
          {}
        return {
          id: customer.id,
          name: customer.name,
          email: customer.email,
          role: customer.role,
          createdAt: customer.createdAt ? new Date(customer.createdAt).toISOString() : null,
          ordersCount: analytics.ordersCount || 0,
          totalSpent: analytics.totalSpent || 0,
        }
      })

      const enrichedStaff = rawStaff.map((member) => {
        const analytics =
          analyticsStaffByKey.get(`id:${member.id}`) ||
          analyticsStaffByKey.get(`email:${(member.email || "").toLowerCase()}`) ||
          {}
        return {
          id: member.id,
          name: member.name,
          email: member.email,
          role: member.role,
          createdAt: member.createdAt ? new Date(member.createdAt).toISOString() : analytics.createdAt || null,
        }
      })

      state.customers.list = enrichedCustomers
      state.staff = enrichedStaff

      const now = new Date()
      const month = now.getMonth()
      const year = now.getFullYear()

      state.customers.metrics = {
        active: enrichedCustomers.length,
        newThisMonth: enrichedCustomers.filter((customer) => {
          if (!customer.createdAt) return false
          const createdDate = new Date(customer.createdAt)
          return createdDate.getFullYear() === year && createdDate.getMonth() === month
        }).length,
        returning: enrichedCustomers.filter((customer) => (customer.ordersCount || 0) > 0).length,
      }
    } catch (usersError) {
      console.warn("No se pudieron actualizar los listados de usuarios:", usersError)
      state.customers.list = analyticsCustomersList
      state.staff = analyticsStaffList
      state.customers.metrics = data.customers?.metrics || state.customers.metrics
    }

    loadOverviewData()
    applyOrderFilters()
    loadProductsData()
    loadCustomersData()
    loadStaffData()
  } catch (error) {
    console.error("Error cargando dashboard:", error)
    if (showFeedback) {
      showToast(error.message || "No pudimos cargar el dashboard", "error")
    }
  } finally {
    isFetchingDashboard = false
  }
}

document.addEventListener("DOMContentLoaded", async () => {
  try {
    if (!currentUser) return

    document.getElementById("dashboardUserName").textContent = currentUser.name
    document.getElementById("dashboardUserRole").textContent = currentUser.role

    if (currentUser.role === "admin") {
      document.body.classList.add("admin-user")
    }

    initSidebar()
    initNavigation()
    initModals()
    setupOrderFilters()
    setupOrdersSearch()
    setupInventoryFilters()
    initPromotionsModule()
    initDiscountCodesModule()

    await fetchInventoryProducts(true)
    await fetchPromotions(false)
    await loadDashboard(true)

    setupRealTimeUpdates()
  } catch (err) {
    console.error("Error durante inicialización:", err)
    showToast(err.message || "Hubo un error inicializando la página", "error")
  }
})

function initSidebar() {
  const sidebar = document.getElementById("sidebar")
  const sidebarToggle = document.getElementById("sidebarToggle")
  const mobileMenuBtn = document.getElementById("mobileMenuBtn")

  sidebarToggle.addEventListener("click", () => {
    sidebar.classList.toggle("collapsed")
  })

  mobileMenuBtn.addEventListener("click", () => {
    sidebar.classList.toggle("mobile-open")
  })

  document.addEventListener("click", (e) => {
    if (window.innerWidth <= 968) {
      if (!sidebar.contains(e.target) && !mobileMenuBtn.contains(e.target)) {
        sidebar.classList.remove("mobile-open")
      }
    }
  })
}

function initNavigation() {
  const navItems = document.querySelectorAll(".nav-item")
  const sections = document.querySelectorAll(".content-section")

  navItems.forEach((item) => {
    item.addEventListener("click", (e) => {
      e.preventDefault()

      const sectionName = item.dataset.section

      navItems.forEach((nav) => nav.classList.remove("active"))
      item.classList.add("active")

      sections.forEach((section) => section.classList.remove("active"))
      document.getElementById(`${sectionName}-section`).classList.add("active")

      const titles = {
        overview: { title: "Vista General", subtitle: "Resumen de tu tienda" },
        orders: { title: "Gestión de Pedidos", subtitle: "Administra y procesa los pedidos" },
        products: { title: "Productos", subtitle: "Analítica de productos y rendimiento" },
        inventory: { title: "Gestión de Inventario", subtitle: "Administra el catálogo de productos" },
        customers: { title: "Clientes", subtitle: "Información de clientes registrados" },
        staff: { title: "Gestión de Personal", subtitle: "Administra el equipo y sus permisos" },
        offers: { title: "Gestión de Ofertas", subtitle: "Crea y administra promociones" },
        "discount-codes": { title: "Códigos de Descuento", subtitle: "Gestiona los códigos de descuento" }
      }

      document.getElementById("sectionTitle").textContent = titles[sectionName].title
      document.getElementById("sectionSubtitle").textContent = titles[sectionName].subtitle

      if (window.innerWidth <= 968) {
        document.getElementById("sidebar").classList.remove("mobile-open")
      }
    })
  })
}

function loadOverviewData() {
  document.getElementById("totalSales").textContent = formatCurrency(state.totals.sales)
  document.getElementById("totalOrders").textContent = state.totals.orders
  document.getElementById("totalCustomers").textContent = state.totals.customers
  document.getElementById("totalProducts").textContent = state.totals.products

  loadRecentOrders()
  loadTopProducts()
  loadMostViewed()
}

function loadRecentOrders() {
  const container = document.getElementById("recentOrdersList")
  const recentOrders = state.recentOrders.slice(0, 5)

  if (!recentOrders.length) {
    container.innerHTML = '<p style="color: var(--gray); text-align: center;">No hay pedidos recientes</p>'
    return
  }

  container.innerHTML = recentOrders
    .map((order) => {
      const itemsLabel = Array.isArray(order.items)
        ? order.items.map((item) => `${item.productName || "Producto"} x${item.quantity || 1}`).join(", ")
        : "N/D"
      return `
        <div style="display: flex; justify-content: space-between; align-items: center; padding: 1rem 0; border-bottom: 1px solid rgba(212, 175, 55, 0.1);">
            <div>
                <p style="color: var(--white); font-weight: 600; margin-bottom: 0.25rem;">#${order.id ?? "N/D"}</p>
                <p style="color: var(--gray); font-size: 0.85rem;">${order.customerName || "Cliente"}</p>
                <p style="color: var(--gray); font-size: 0.75rem;">${itemsLabel}</p>
            </div>
            <div style="text-align: right;">
                <p style="color: var(--gold); font-weight: 600; margin-bottom: 0.25rem;">${formatCurrency(order.total)}</p>
                <span class="status-badge ${String(order.status || "procesando").toLowerCase()}">${order.status || "Procesando"}</span>
            </div>
        </div>
    `
    })
    .join("")
}

function loadTopProducts() {
  const container = document.getElementById("topProductsList")

  if (!state.products.topSelling.length) {
    container.innerHTML = '<p style="color: var(--gray); text-align: center;">Sin datos disponibles</p>'
    return
  }

  container.innerHTML = state.products.topSelling
    .map(
      (product, index) => `
        <div style="display: flex; align-items: center; gap: 1rem; padding: 1rem 0; border-bottom: 1px solid rgba(212, 175, 55, 0.1);">
            <span style="color: var(--gold); font-weight: 700; font-size: 1.25rem; width: 30px;">#${index + 1}</span>
            <img src="${product.imageUrl || DEFAULT_PRODUCT_IMAGE}" alt="${product.name}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 8px;">
            <div style="flex: 1;">
                <p style="color: var(--white); font-weight: 600; margin-bottom: 0.25rem;">${product.name}</p>
                <p style="color: var(--gray); font-size: 0.85rem;">${product.unitsSold || 0} ventas</p>
            </div>
            <p style="color: var(--gold); font-weight: 600;">${formatCurrency(product.price)}</p>
        </div>
    `,
    )
    .join("")
}

function loadMostViewed() {
  const container = document.getElementById("mostViewedList")

  const topViewed = state.products.topViewed || []
  if (!topViewed.length) {
    container.innerHTML = '<p style="color: var(--gray); text-align: center;">Sin datos disponibles</p>'
    return
  }

  container.innerHTML = topViewed
    .map(
      (product, index) => `
        <div style="display: flex; align-items: center; gap: 1rem; padding: 1rem 0; border-bottom: 1px solid rgba(212, 175, 55, 0.1);">
            <span style="color: var(--gold); font-weight: 700; font-size: 1.25rem; width: 30px;">#${index + 1}</span>
            <img src="${product.imageUrl || DEFAULT_PRODUCT_IMAGE}" alt="${product.name}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 8px;">
            <div style="flex: 1;">
                <p style="color: var(--white); font-weight: 600; margin-bottom: 0.25rem;">${product.name}</p>
                <p style="color: var(--gray); font-size: 0.85rem;">${product.revenue ? formatCurrency(product.revenue) : "Sin ventas"}</p>
            </div>
        </div>
    `,
    )
    .join("")
}

function setupOrderFilters() {
  const filterChips = document.querySelectorAll(".filter-chip")
  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      filterChips.forEach((c) => c.classList.remove("active"))
      chip.classList.add("active")
      currentOrderFilter = chip.dataset.status || "all"
      applyOrderFilters()
    })
  })
}

function setupOrdersSearch() {
  const searchInput = document.getElementById("orderSearch")
  if (!searchInput) return
  searchInput.addEventListener("input", (event) => {
    currentOrderSearch = event.target.value.toLowerCase()
    applyOrderFilters()
  })
}

function applyOrderFilters() {
  let dataset = [...state.orders]

  if (currentOrderFilter !== "all") {
    dataset = dataset.filter((order) => String(order.status || "").toLowerCase() === currentOrderFilter)
  }

  if (currentOrderSearch) {
    dataset = dataset.filter(
      (order) =>
        String(order.id || "")
          .toLowerCase()
          .includes(currentOrderSearch) ||
        String(order.customerName || "")
          .toLowerCase()
          .includes(currentOrderSearch) ||
        String(order.customerEmail || "")
          .toLowerCase()
          .includes(currentOrderSearch),
    )
  }

  renderOrdersTable(dataset)
}

function renderOrdersTable(list) {
  const tbody = document.getElementById("ordersTableBody")

  if (!list.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="7" style="text-align: center; color: var(--gray); padding: 2rem;">
          No se encontraron pedidos
        </td>
      </tr>
    `
    return
  }

  tbody.innerHTML = list
    .map((order) => {
      const statusClass = String(order.status || "procesando").toLowerCase()
      const itemsLabel = Array.isArray(order.items)
        ? order.items.map((item) => `${item.productName || "Producto"} x${item.quantity || 1}`).join(", ")
        : "N/D"

      return `
        <tr>
            <td><strong>#${order.id ?? "N/D"}</strong></td>
            <td>
                <div>
                    <p style="margin-bottom: 0.25rem;">${order.customerName || "Cliente"}</p>
                    <p style="color: var(--gray); font-size: 0.85rem;">${order.customerEmail || "Sin email"}</p>
                </div>
            </td>
            <td>${itemsLabel}</td>
            <td><strong style="color: var(--gold);">${formatCurrency(order.total)}</strong></td>
            <td><span class="status-badge ${statusClass}">${order.status || "Procesando"}</span></td>
            <td>${formatDate(order.date)}</td>
            <td class="admin-only">
                <div class="table-actions">
                    ${
                      currentUser.role === "admin"
                        ? `
                        <button class="action-icon-btn" onclick="changeOrderStatus('${order.id}')" title="Cambiar estado">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                            </svg>
                        </button>
                        <button class="action-icon-btn" onclick="deleteOrder('${order.id}')" title="Eliminar">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"></polyline>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            </svg>
                        </button>
                    `
                        : ""
                    }
                </div>
            </td>
        </tr>
    `
    })
    .join("")
}

function changeOrderStatus() {
  showToast("Gestión de estado en desarrollo", "error")
}

async function deleteOrder(orderId) {
  if (!orderId) {
    showToast("No pudimos identificar el pedido", "error")
    return
  }

  if (!confirm("¿Estás seguro de eliminar este pedido?")) return

  try {
    await requestJSON(ENDPOINTS.deleteOrder(orderId), { method: "DELETE" })
    showToast("Pedido eliminado correctamente")
    await loadDashboard(false)
  } catch (error) {
    console.error("Error eliminando pedido:", error)
    showToast(error.message || "No pudimos eliminar el pedido", "error")
  }
}

function loadProductsData() {
  const topSellingContainer = document.getElementById("topSellingProducts")
  const topViewedContainer = document.getElementById("topViewedProducts")

  const topSelling = (state.products.topSelling || []).map(normalizeSummaryProduct)
  const topViewed = (state.products.topViewed || []).map(normalizeSummaryProduct)

  if (!topSelling.length) {
    topSellingContainer.innerHTML = '<p style="color: var(--gray); text-align: center;">Sin datos disponibles</p>'
  } else {
    topSellingContainer.innerHTML = topSelling
      .map(
        (product, index) => `
          <div style="display: flex; align-items: center; gap: 1rem; padding: 1rem 0; border-bottom: 1px solid rgba(212, 175, 55, 0.1);">
              <span style="color: var(--gold); font-weight: 700; font-size: 1.5rem; width: 40px;">#${index + 1}</span>
              <img src="${product.imageUrl || DEFAULT_PRODUCT_IMAGE}" alt="${product.name}" style="width: 60px; height: 60px; object-fit: cover; border-radius: 8px;">
              <div style="flex: 1;">
                  <p style="color: var(--white); font-weight: 600; margin-bottom: 0.25rem;">${product.name}</p>
                  <p style="color: var(--gray); font-size: 0.85rem;">${product.unitsSold || 0} ventas</p>
              </div>
              <p style="color: var(--gold); font-weight: 700; font-size: 1.1rem;">${formatCurrency(product.price)}</p>
          </div>
      `,
      )
      .join("")
  }

  if (!topViewed.length) {
    topViewedContainer.innerHTML = '<p style="color: var(--gray); text-align: center;">Sin datos disponibles</p>'
  } else {
    topViewedContainer.innerHTML = topViewed
      .map(
        (product, index) => `
          <div style="display: flex; align-items: center; gap: 1rem; padding: 1rem 0; border-bottom: 1px solid rgba(212, 175, 55, 0.1);">
              <span style="color: var(--gold); font-weight: 700; font-size: 1.5rem; width: 40px;">#${index + 1}</span>
              <img src="${product.imageUrl || DEFAULT_PRODUCT_IMAGE}" alt="${product.name}" style="width: 60px; height: 60px; object-fit: cover; border-radius: 8px;">
              <div style="flex: 1;">
                  <p style="color: var(--white); font-weight: 600; margin-bottom: 0.25rem;">${product.name}</p>
                  <p style="color: var(--gray); font-size: 0.85rem;">Ingresos: ${product.revenue ? formatCurrency(product.revenue) : "0"}</p>
              </div>
          </div>
      `,
      )
      .join("")
  }
}

async function fetchInventoryProducts(showFeedback = true) {
  try {
    if (showFeedback) showToast("Cargando productos...", "info")
    const responseData = await requestJSON(`${API_BASE_URL}/products`)
    
    // Handle both array (legacy) and object (paginated) responses
    const data = Array.isArray(responseData) ? responseData : (responseData.data || [])
    
    if (!Array.isArray(data)) {
      throw new Error("Formato de respuesta inválido")
    }
    
    state.inventory = data.map(normalizeInventoryProduct)
    localStorage.setItem("inventoryCache", JSON.stringify(state.inventory))

    applyInventoryFilters()
    refreshPromotionProductOptions()
    if (showFeedback) showToast("Productos cargados correctamente", "success")
  } catch (error) {
    console.error("Error cargando inventario:", error)
    if (showFeedback) showToast("Error al cargar productos: " + (error.message || "Error desconocido"), "error")

    const cachedInventory = localStorage.getItem("inventoryCache")
    if (cachedInventory) {
      try {
        state.inventory = JSON.parse(cachedInventory)
        applyInventoryFilters()
        refreshPromotionProductOptions()
        if (showFeedback) {
          showToast("Mostrando inventario en caché", "success")
        }
        return
      } catch (cacheError) {
        console.error("[v0] Error cargando caché de inventario:", cacheError)
      }
    }

    if (showFeedback) {
      showToast(error.message || "No pudimos cargar los productos", "error")
    }
  }
}

function formatFamiliesList(families) {
  if (!families || !families.length) {
    return "Sin familias"
  }
  return families.map((family) => normalizeFamilyLabel(family)).join(", ")
}

function applyInventoryFilters() {
  let dataset = [...state.inventory]

  if (currentInventoryCategory) {
    dataset = dataset.filter((product) => product.genero === currentInventoryCategory)
  }

  if (currentInventorySearch) {
    const query = currentInventorySearch
    dataset = dataset.filter(
      (product) =>
        product.name.toLowerCase().includes(query) ||
        product.description.toLowerCase().includes(query) ||
        formatFamiliesList(product.familias).toLowerCase().includes(query),
    )
  }

  renderInventoryTable(dataset)
}

function renderInventoryTable(productsList) {
  const tbody = document.getElementById("inventoryTableBody")
  const canManage = canManageInventory()

  if (!tbody) return

  if (!productsList.length) {
    tbody.innerHTML = `
      <tr>
        <td colspan="8" style="text-align: center; color: var(--gray); padding: 2rem;">
          No se encontraron productos
        </td>
      </tr>
    `
    return
  }

  tbody.innerHTML = productsList
    .map(
      (product) => `
        <tr>
            <td>#${product.id}</td>
            <td>
                <div class="inventory-table-image">
                    <img src="${product.imageUrl}" alt="${product.name}">
                </div>
            </td>
            <td>
                <div>
                    <p style="margin-bottom: 0.25rem; font-weight: 600;">${product.name}</p>
                    <div class="description-container">
                        <p class="description-text" id="desc-${product.id}" style="color: var(--gray); font-size: 0.85rem; display: none;">${product.description}</p>
                        <button class="description-toggle" onclick="toggleDescription(${product.id})" style="background: none; border: none; color: var(--gold-dark); cursor: pointer; font-size: 0.75rem; font-weight: 600; padding: 0; margin: 0;">Ver descripción</button>
                    </div>
                </div>
            </td>
            <td>${formatCategoryLabel(product.genero)}</td>
            <td>
                <div class="chip-list chip-list--dense">
                    ${renderFamilyChipsHTML(product.familias, "Sin familias")}
                </div>
            </td>
            <td><strong style="color: var(--gold);">${formatCurrency(product.price)}</strong></td>
            <td>${formatDate(product.createdAt)}</td>
            <td>
                ${
                  canManage
                    ? `<div class="table-actions">
                        <button class="action-icon-btn" onclick="openEditProduct(${product.id})" title="Editar">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                                <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                            </svg>
                        </button>
                        <button class="action-icon-btn" onclick="handleDeleteProduct(${product.id})" title="Eliminar">
                            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                                <polyline points="3 6 5 6 21 6"></polyline>
                                <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                            </svg>
                        </button>
                    </div>`
                    : '<span class="table-hint">Sin permisos</span>'
                }
            </td>
        </tr>
    `,
    )
    .join("")
}

function setupInventoryFilters() {
  const searchInput = document.getElementById("productSearch")
  const categoryFilter = document.getElementById("productCategoryFilter")

  if (searchInput) {
    searchInput.addEventListener("input", (event) => {
      currentInventorySearch = event.target.value.toLowerCase()
      applyInventoryFilters()
    })
  }

  // Edit staff modal handlers
  const editStaffModal = document.getElementById("editStaffModal")
  const closeEditStaffModal = document.getElementById("closeEditStaffModal")
  const editStaffForm = document.getElementById("editStaffForm")

  if (closeEditStaffModal && editStaffModal) {
    closeEditStaffModal.addEventListener("click", () => editStaffModal.classList.remove("active"))
  }

  if (editStaffForm) {
    editStaffForm.addEventListener("submit", async (event) => {
      event.preventDefault()

      if (!currentUser || currentUser.role !== "admin") {
        showToast("Solo los administradores pueden editar personal", "error")
        return
      }

      const name = document.getElementById("editStaffName").value.trim()
      const email = document.getElementById("editStaffEmail").value.trim()
      const password = document.getElementById("editStaffPassword").value
      const role = document.getElementById("editStaffRole").value

      if (!name || !email || !role) {
        showToast("Completa todos los campos requeridos", "error")
        return
      }

      const submitButton = editStaffForm.querySelector('button[type="submit"]')
      submitButton.disabled = true

      try {
        // Try plausible update endpoints
        const updateCandidates = [
          ENDPOINTS.updateUser,
          `${API_BASE_URL}/admin/users`,
          `${API_BASE_URL}/admin/updateUser`,
          `${API_BASE_URL}/admin/update_user`,
          `${API_BASE_URL}/admin/users/update`,
        ]

        let updated = false
        let lastErr = null
        for (const url of updateCandidates) {
          if (!url) continue
          try {
            await requestJSON(url, { method: "PUT", body: { email, name, ...(password ? { password } : {}) } })
            updated = true
            break
          } catch (err) {
            lastErr = err
            if (err && err.status && err.status !== 404) {
              break
            }
          }
        }

        if (!updated && lastErr) {
          console.warn(
            "No se pudieron actualizar nombre/clave (endpoints faltantes). Continuando con asignación de rol.",
            lastErr,
          )
        }

        // Update role
        const assignEndpoint = role === "admin" ? ENDPOINTS.assignAdmin : ENDPOINTS.assignSupervisor
        await requestJSON(assignEndpoint, { method: "PUT", body: { email } })

        showToast("Miembro actualizado correctamente")
        editStaffModal.classList.remove("active")
        await loadDashboard(false)
      } catch (error) {
        console.error("Error actualizando personal:", error)
        showToast(error.message || "No pudimos actualizar al miembro del personal", "error")
      } finally {
        submitButton.disabled = false
      }
    })
  }

  if (categoryFilter) {
    categoryFilter.addEventListener("change", (event) => {
      currentInventoryCategory = event.target.value
      applyInventoryFilters()
    })
  }
}

function loadCustomersData() {
  const metrics = state.customers.metrics || { active: 0, newThisMonth: 0, returning: 0 }
  document.getElementById("activeCustomers").textContent = metrics.active || 0
  document.getElementById("newCustomersMonth").textContent = metrics.newThisMonth || 0
  document.getElementById("returningCustomers").textContent = metrics.returning || 0

  const container = document.getElementById("customersList")

  if (!state.customers.list.length) {
    container.innerHTML = '<p style="color: var(--gray); text-align: center;">No hay clientes registrados</p>'
    return
  }

  container.innerHTML = state.customers.list
    .map(
      (customer) => `
        <div style="display: flex; align-items: center; justify-content: space-between; padding: 1rem 0; border-bottom: 1px solid rgba(212, 175, 55, 0.1);">
            <div style="display: flex; align-items: center; gap: 1rem;">
                <div style="width: 40px; height: 40px; border-radius: 50%; background: linear-gradient(135deg, var(--green), var(--green-light)); display: flex; align-items: center; justify-content: center;">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                        <circle cx="12" cy="7" r="4"></circle>
                    </svg>
                </div>
                <div>
                    <p style="color: var(--white); font-weight: 600; margin-bottom: 0.25rem;">${customer.name || "Cliente"}</p>
                    <p style="color: var(--gray); font-size: 0.85rem;">${customer.email || "Sin email"}</p>
                    <p style="color: var(--gray); font-size: 0.75rem;">Pedidos: ${customer.ordersCount || 0} • Gastado: ${formatCurrency(
                      customer.totalSpent || 0,
                    )}</p>
                </div>
            </div>
            <p style="color: var(--gray); font-size: 0.85rem;">
                Registrado: ${formatDate(customer.createdAt)}
            </p>
        </div>
    `,
    )
    .join("")
}

function loadStaffData() {
  const container = document.getElementById("staffGrid")

  if (!state.staff.length) {
    container.innerHTML =
      '<p style="color: var(--gray); text-align: center; grid-column: 1/-1;">No hay personal registrado</p>'
    return
  }

  container.innerHTML = state.staff
    .map(
      (member) => `
        <div class="staff-card">
            <div class="staff-avatar">
                <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"></path>
                    <circle cx="12" cy="7" r="4"></circle>
                </svg>
            </div>
            <p class="staff-name">${member.name || "Miembro"}</p>
            <p class="staff-email">${member.email || "Sin email"}</p>
            <span class="staff-role-badge">${member.role || "N/D"}</span>
            ${
              currentUser.role === "admin" && member.email !== currentUser.email
                ? `
          <!-- Removed edit button, keeping only delete button -->
          <button class="staff-delete" onclick="removeStaff('${member.email.replace("'", "\\'")}')" title="Eliminar personal">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="3 6 5 6 21 6"></polyline>
              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
            </svg>
          </button>
        `
                : ""
            }
        </div>
    `,
    )
    .join("")
}

async function removeStaff(email) {
  if (!currentUser || currentUser.role !== "admin") {
    showToast("Solo los administradores pueden eliminar personal", "error")
    return
  }

  if (!email) {
    showToast("Email no válido", "error")
    return
  }

  if (email === currentUser.email) {
    showToast("No puedes eliminarte a ti mismo", "error")
    return
  }

  if (!confirm(`¿Estás seguro de que deseas eliminar al miembro del personal con email ${email}?`)) {
    return
  }

  try {
    let staff = JSON.parse(localStorage.getItem("staff")) || []

    staff = staff.filter((member) => member.email !== email)

    localStorage.setItem("staff", JSON.stringify(staff))

    showToast("Personal eliminado correctamente")

    displayStaff()
  } catch (error) {
    console.error("Error eliminando personal:", error)
    showToast("No pudimos eliminar al miembro del personal", "error")
  }
}

// Open the Edit Staff modal and prefill values
function openEditStaffModal(email) {
  const member = state.staff.find((m) => m.email === email)
  if (!member) {
    showToast("Miembro no encontrado", "error")
    return
  }

  const modal = document.getElementById("editStaffModal")
  if (!modal) return

  document.getElementById("editStaffName").value = member.name || ""
  document.getElementById("editStaffEmail").value = member.email || ""
  document.getElementById("editStaffPassword").value = ""
  document.getElementById("editStaffRole").value = (member.role || "").toLowerCase() || "supervisor"

  modal.classList.add("active")
}

function initModals() {
  const addStaffBtn = document.getElementById("addStaffBtn")
  const addStaffModal = document.getElementById("addStaffModal")
  const closeStaffModal = document.getElementById("closeStaffModal")
  const addStaffForm = document.getElementById("addStaffForm")

  if (addStaffBtn && addStaffModal && closeStaffModal && addStaffForm) {
    addStaffBtn.addEventListener("click", () => {
      if (currentUser.role !== "admin") {
        showToast("Solo los administradores pueden gestionar el personal", "error")
        return
      }
      addStaffModal.classList.add("active")
    })

    closeStaffModal.addEventListener("click", () => {
      addStaffModal.classList.remove("active")
    })

    addStaffForm.addEventListener("submit", async (event) => {
      event.preventDefault()

      if (currentUser.role !== "admin") {
        showToast("Solo los administradores pueden gestionar el personal", "error")
        return
      }

      const name = document.getElementById("staffName").value.trim()
      const email = document.getElementById("staffEmail").value.trim()
      const password = document.getElementById("staffPassword").value
      const role = document.getElementById("staffRole").value

      if (!name || !email || !password || !role) {
        showToast("Completa todos los campos", "error")
        return
      }

      const submitButton = addStaffForm.querySelector('button[type="submit"]')
      submitButton.disabled = true

      try {
        let registerSucceeded = false
        try {
          await requestJSON(ENDPOINTS.register, {
            method: "POST",
            body: { name, email, password },
          })
          registerSucceeded = true
        } catch (error) {
          if (
            !String(error.message || "")
              .toLowerCase()
              .includes("ya existe")
          ) {
            throw error
          }
        }

        const assignEndpoint = role === "admin" ? ENDPOINTS.assignAdmin : ENDPOINTS.assignSupervisor
        await requestJSON(assignEndpoint, {
          method: "PUT",
          body: { email },
        })

        showToast(registerSucceeded ? "Personal creado correctamente" : "Rol actualizado correctamente")
        addStaffModal.classList.remove("active")
        addStaffForm.reset()
        await loadDashboard(false)
      } catch (error) {
        console.error("Error gestionando personal:", error)
        showToast(error.message || "No pudimos completar la acción", "error")
      } finally {
        submitButton.disabled = false
      }
    })
  }

  const addOrderBtn = document.getElementById("addOrderBtn")
  const addOrderModal = document.getElementById("addOrderModal")
  const closeOrderModal = document.getElementById("closeOrderModal")

  if (addOrderBtn && addOrderModal) {
    addOrderBtn.addEventListener("click", () => {
      showToast("Gestión de pedidos en desarrollo", "error")
    })
  }

  closeOrderModal?.addEventListener("click", () => {
    addOrderModal?.classList.remove("active")
  })

  addProductModalElement = document.getElementById("addProductModal")
  editProductModalElement = document.getElementById("editProductModal")
  addProductFormElement = document.getElementById("addProductForm")
  editProductFormElement = document.getElementById("editProductForm")
  addProductFamiliasSelect = document.getElementById("productFamilias")
  editProductFamiliasSelect = document.getElementById("editProductFamilias")
  editProductGeneroSelect = document.getElementById("editProductGenero")
  editProductImageInput = document.getElementById("editProductImage")
  addProductPreviewImage = document.getElementById("addProductPreviewImage")
  addProductPreviewFamilies = document.getElementById("addProductPreviewFamilies")
  editProductPreviewImage = document.getElementById("editProductPreviewImage")
  editProductPreviewFamilies = document.getElementById("editProductPreviewFamilies")

  const addProductImageInput = document.getElementById("productImage")
  const addProductBtn = document.getElementById("addProductBtn")
  const closeAddProductModal = document.getElementById("closeAddProductModal")
  const closeEditProductModal = document.getElementById("closeEditProductModal")

  // Click-to-open and drag/drop for product image areas (add & edit)
  const addImageArea = document.getElementById("imageUploadArea")
  const editImageArea = document.getElementById("editImageUploadArea")

  function wireDropArea(areaEl, inputEl, previewEl, fallbackSetter) {
    if (!areaEl || !inputEl) return
    areaEl.addEventListener("click", () => inputEl.click())

    areaEl.addEventListener("dragover", (e) => {
      e.preventDefault()
      areaEl.classList.add("dragover")
    })
    areaEl.addEventListener("dragleave", () => areaEl.classList.remove("dragover"))

    areaEl.addEventListener("drop", (e) => {
      e.preventDefault()
      areaEl.classList.remove("dragover")
      const file = (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]) || null
      if (!file) return

      // Try to assign to the input via DataTransfer (works in modern browsers)
      try {
        const dt = new DataTransfer()
        dt.items.add(file)
        inputEl.files = dt.files
      } catch (err) {
        // Fallback: read as DataURL and store for submission
        const reader = new FileReader()
        reader.onload = () => {
          if (typeof fallbackSetter === "function") fallbackSetter(reader.result)
        }
        reader.readAsDataURL(file)
      }

      // Update preview
      try {
        updatePreviewImageFromSource(previewEl, file, DEFAULT_PRODUCT_IMAGE)
      } catch (err) {
        // ignore
      }

      // Fire change event to reuse existing change handlers
      inputEl.dispatchEvent(new Event("change"))
    })
  }

  wireDropArea(
    addImageArea,
    addProductImageInput,
    addProductPreviewImage,
    (dataUrl) => (addProductImageFallbackDataURL = dataUrl),
  )
  wireDropArea(
    editImageArea,
    editProductImageInput,
    editProductPreviewImage,
    (dataUrl) => (editProductImageFallbackDataURL = dataUrl),
  )

  if (addProductBtn && !canManageInventory()) {
    addProductBtn.style.display = "none"
  }

  if (addProductBtn && addProductModalElement) {
    addProductBtn.addEventListener("click", () => {
      if (!canManageInventory()) {
        showToast("No tienes permiso para gestionar productos", "error")
        return
      }
      addProductFormElement?.reset()
      resetProductPreview("add")
      addProductModalElement.classList.add("active")
    })
  }

  closeAddProductModal?.addEventListener("click", () => {
    addProductModalElement?.classList.remove("active")
    addProductFormElement?.reset()
    resetProductPreview("add")
  })

  closeEditProductModal?.addEventListener("click", () => {
    editProductModalElement?.classList.remove("active")
    editProductFormElement?.reset()
    if (editProductImageInput) {
      editProductImageInput.value = ""
    }
    resetProductPreview("edit")
  })

  addProductImageInput?.addEventListener("change", () => {
    const file = addProductImageInput.files[0]
    if (file) {
      if (!file.type.startsWith("image/")) {
        showToast("Por favor selecciona un archivo de imagen válido", "error")
        addProductImageInput.value = ""
        return
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast("La imagen no puede ser mayor a 5MB", "error")
        addProductImageInput.value = ""
        return
      }
    }
    updatePreviewImageFromSource(addProductPreviewImage, file, DEFAULT_PRODUCT_IMAGE)
  })

  editProductImageInput?.addEventListener("change", () => {
    const file = editProductImageInput.files[0]
    if (file) {
      if (!file.type.startsWith("image/")) {
        showToast("Por favor selecciona un archivo de imagen válido", "error")
        editProductImageInput.value = ""
        return
      }
      if (file.size > 5 * 1024 * 1024) {
        showToast("La imagen no puede ser mayor a 5MB", "error")
        editProductImageInput.value = ""
        return
      }
    }
    const fallback = editProductPreviewImage?.dataset.original || DEFAULT_PRODUCT_IMAGE
    updatePreviewImageFromSource(editProductPreviewImage, file, fallback)
  })

  const productNameInput = document.getElementById("productName")
  const productPriceInput = document.getElementById("productPrice")
  const productGeneroSelect = document.getElementById("productGenero")
  const productCasaSelect = document.getElementById("productCasa") // Assuming this is the new ID for "Casa"
  const updateAddPreview = () => {
    // Actualizar nombre
    if (productNameInput) {
      document.getElementById("previewProductName").textContent = productNameInput.value.trim() || "Nombre del producto"
    }

    // Actualizar precio
    if (productPriceInput) {
      const price = productPriceInput.value ? Number.parseFloat(productPriceInput.value) : 0
      document.getElementById("previewProductPrice").textContent = formatCurrency(price)
    }

    // Actualizar categoría
    if (productGeneroSelect) {
      const generoValue = productGeneroSelect.value
      document.getElementById("previewCategory").textContent = generoValue
        ? formatCategoryLabel(generoValue)
        : "No seleccionada"
    }

    if (productCasaSelect) {
      const casaValue = productCasaSelect.value
      document.getElementById("previewCasa").textContent = casaValue || "No seleccionada"
    }
  }
  productNameInput?.addEventListener("input", updateAddPreview)
  productPriceInput?.addEventListener("input", updateAddPreview)
  productGeneroSelect?.addEventListener("change", updateAddPreview)
  productCasaSelect?.addEventListener("change", updateAddPreview)

  addProductFamiliasSelect?.addEventListener("change", () => {
    const selected = Array.from(addProductFamiliasSelect.selectedOptions).map((option) => option.value)
    renderFamilyChips(addProductPreviewFamilies, selected, "Sin familias seleccionadas")
  })

  // If familias are represented as checkbox inputs (HTML variant), wire them to update preview for add form
  if (!addProductFamiliasSelect) {
    const addFamiliasCheckboxes = addProductFormElement
      ? addProductFormElement.querySelectorAll('input[name="familias"]')
      : []
    if (addFamiliasCheckboxes && addFamiliasCheckboxes.length) {
      Array.from(addFamiliasCheckboxes).forEach((cb) =>
        cb.addEventListener("change", () => {
          const selected = Array.from(addFamiliasCheckboxes)
            .filter((c) => c.checked)
            .map((c) => c.value)
          renderFamilyChips(addProductPreviewFamilies, selected, "Sin familias seleccionadas")
        }),
      )
    }
  }

  // Update edit preview on field changes
  const updateEditPreview = () => {
    const nameEl = document.getElementById("editProductName")
    const priceEl = document.getElementById("editProductPrice")
    const generoEl = document.getElementById("editProductGenero")
    const casaEl = document.getElementById("editProductCasa")
    if (nameEl)
      document.getElementById("editPreviewProductName").textContent = nameEl.value.trim() || "Nombre del producto"
    if (priceEl)
      document.getElementById("editPreviewProductPrice").textContent = formatCurrency(Number(priceEl.value || 0))
    if (generoEl)
      document.getElementById("editPreviewCategory").textContent = generoEl.value
        ? formatCategoryLabel(generoEl.value)
        : "No seleccionada"
    if (casaEl) document.getElementById("editPreviewCasa").textContent = casaEl.value || "No seleccionada"
  }

  document.getElementById("editProductName")?.addEventListener("input", updateEditPreview)
  document.getElementById("editProductPrice")?.addEventListener("input", updateEditPreview)
  document.getElementById("editProductGenero")?.addEventListener("change", updateEditPreview)
  document.getElementById("editProductCasa")?.addEventListener("change", updateEditPreview)

  if (editProductFamiliasSelect) {
    editProductFamiliasSelect.addEventListener("change", () => {
      const selected = Array.from(editProductFamiliasSelect.selectedOptions).map((option) => option.value)
      renderFamilyChips(editProductPreviewFamilies, selected, "Sin familias seleccionadas")
    })
  }
  // Wire edit form checkbox familias to update preview if multi-select not present
  if (!editProductFamiliasSelect) {
    const editFormEl = editProductFormElement || document.getElementById("editProductForm")
    const editFamiliasCheckboxes = editFormEl ? editFormEl.querySelectorAll('input[name="familias"]') : []
    if (editFamiliasCheckboxes && editFamiliasCheckboxes.length) {
      Array.from(editFamiliasCheckboxes).forEach((cb) =>
        cb.addEventListener("change", () => {
          const selected = Array.from(editFamiliasCheckboxes)
            .filter((c) => c.checked)
            .map((c) => c.value)
          renderFamilyChips(editProductPreviewFamilies, selected, "Sin familias seleccionadas")
        }),
      )
    }
  }

  if (addProductFormElement) {
    addProductFormElement.addEventListener("submit", async (event) => {
      event.preventDefault()
      if (!canManageInventory()) {
        showToast("No tienes permiso para gestionar productos", "error")
        return
      }
      if (isSubmittingProduct) return
      isSubmittingProduct = true

      try {
        // Read familias either from the multi-select (if present) or from checkbox inputs (name="familias")
        let familias = []
        if (addProductFamiliasSelect) {
          familias = Array.from(addProductFamiliasSelect.selectedOptions).map((option) => option.value)
        } else {
          const checkboxList = addProductFormElement.querySelectorAll('input[name="familias"]')
          if (checkboxList && checkboxList.length) {
            familias = Array.from(checkboxList)
              .filter((c) => c.checked)
              .map((c) => c.value)
          }
        }

        const formData = new FormData()
        formData.append("name", document.getElementById("productName").value.trim())
        formData.append("description", document.getElementById("productDescription").value.trim())
        formData.append("price", document.getElementById("productPrice").value)
        formData.append("genero", document.getElementById("productGenero").value)
        // Send familias as a JSON array so backend can accept structured data
        formData.append("familias", JSON.stringify(familias))

        const imageFile = addProductImageInput?.files?.[0]
        if (imageFile) {
          formData.append("image", imageFile)
        } else if (addProductImageFallbackDataURL) {
          const blob = dataURLToBlob(addProductImageFallbackDataURL)
          if (blob) formData.append("image", blob, "image.png")
          addProductImageFallbackDataURL = null
        }

        await requestJSON(ENDPOINTS.addProduct, {
          method: "POST",
          body: formData,
        })

        showToast("Producto creado correctamente")
        addProductModalElement?.classList.remove("active")
        addProductFormElement.reset()
        resetProductPreview("add")
        await fetchInventoryProducts(true)
      } catch (error) {
        console.error("Error creando producto:", error)
        showToast(error.message || "No pudimos crear el producto", "error")
      } finally {
        isSubmittingProduct = false
      }
    })
  }

  if (editProductFormElement) {
    editProductFormElement.addEventListener("submit", async (event) => {
      event.preventDefault()
      if (!canManageInventory()) {
        showToast("No tienes permiso para gestionar productos", "error")
        return
      }
      if (isSubmittingProduct) return
      isSubmittingProduct = true

      try {
        const productId = document.getElementById("editProductId").value
        if (!productId) throw new Error("Producto no encontrado")

        // Read familias either from multi-select or from checkbox inputs
        let familias = []
        if (editProductFamiliasSelect) {
          familias = Array.from(editProductFamiliasSelect.selectedOptions).map((option) => option.value)
        } else {
          const formEl = editProductFormElement || document.getElementById("editProductForm")
          const checkboxList = formEl ? formEl.querySelectorAll('input[name="familias"]') : []
          if (checkboxList && checkboxList.length) {
            familias = Array.from(checkboxList)
              .filter((c) => c.checked)
              .map((c) => c.value)
          }
        }

        const formData = new FormData()
        formData.append("name", document.getElementById("editProductName").value.trim())
        formData.append("description", document.getElementById("editProductDescription").value.trim())
        formData.append("price", document.getElementById("editProductPrice").value)
        formData.append("genero", document.getElementById("editProductGenero").value)
        formData.append("familias", JSON.stringify(familias))

        const newImage = editProductImageInput?.files?.[0]
        if (newImage) {
          formData.append("image", newImage)
        } else if (editProductImageFallbackDataURL) {
          const blob = dataURLToBlob(editProductImageFallbackDataURL)
          if (blob) formData.append("image", blob, "image.png")
          editProductImageFallbackDataURL = null
        }

        await requestJSON(ENDPOINTS.updateProduct(productId), {
          method: "PUT",
          body: formData,
        })

        showToast("Producto actualizado correctamente")
        editProductModalElement?.classList.remove("active")
        editProductFormElement.reset()
        if (editProductImageInput) {
          editProductImageInput.value = ""
        }
        resetProductPreview("edit")
        await fetchInventoryProducts(true)
      } catch (error) {
        console.error("Error actualizando producto:", error)
        showToast(error.message || "No pudimos actualizar el producto", "error")
      } finally {
        isSubmittingProduct = false
      }
    })
  }
  ;[addStaffModal, addOrderModal, addProductModalElement, editProductModalElement].forEach((modal) => {
    if (!modal) return
    modal.addEventListener("click", (event) => {
      if (event.target === modal) {
        modal.classList.remove("active")
        if (modal === addProductModalElement) {
          addProductFormElement?.reset()
          resetProductPreview("add")
        } else if (modal === editProductModalElement) {
          editProductFormElement?.reset()
          if (editProductImageInput) {
            editProductImageInput.value = ""
          }
          resetProductPreview("edit")
        }
      }
    })
  })

  resetProductPreview("add")
  resetProductPreview("edit")
}

function setupRealTimeUpdates() {
  setInterval(() => {
    loadDashboard(false)
    fetchInventoryProducts(false).catch((err) => console.error("Inventario en vivo falló:", err))
    fetchPromotions(false).catch((err) => console.error("Promociones en vivo fallaron:", err))
  }, 60000)
}

function openEditProduct(productId) {
  if (!canManageInventory()) {
    showToast("No tienes permiso para gestionar productos", "error")
    return
  }

  const numericId = Number(productId)
  const product = state.inventory.find((item) => Number(item.id) === numericId)

  if (!product) {
    showToast("Producto no encontrado", "error")
    return
  }

  document.getElementById("editProductId").value = product.id
  document.getElementById("editProductName").value = product.name
  document.getElementById("editProductDescription").value = product.description
  document.getElementById("editProductPrice").value = product.price

  if (editProductGeneroSelect) {
    let generoValue = product.generoRaw || product.genero
    if (generoValue === "men") generoValue = "hombre"
    else if (generoValue === "women") generoValue = "mujer"
    editProductGeneroSelect.value = generoValue
  }

  if (editProductFamiliasSelect) {
    setMultiSelectValues(editProductFamiliasSelect, product.familias)
  }

  // If familias are represented as checkbox inputs (older HTML), set their checked state
  const editFormEl = editProductFormElement || document.getElementById("editProductForm")
  if (editFormEl) {
    const checkboxList = editFormEl.querySelectorAll('input[name="familias"]')
    if (checkboxList && checkboxList.length) {
      Array.from(checkboxList).forEach((cb) => {
        try {
          cb.checked = (product.familias || []).map((f) => f.toString()).includes(cb.value.toString())
        } catch (err) {
          cb.checked = false
        }
      })
    }
  }

  if (editProductImageInput) {
    editProductImageInput.value = ""
  }

  resetProductPreview("edit", product)

  // Also set the edit preview textual fields
  try {
    document.getElementById("editPreviewProductName").textContent = product.name || "Nombre del producto"
    document.getElementById("editPreviewProductPrice").textContent = formatCurrency(product.price || 0)
    document.getElementById("editPreviewCategory").textContent = product.genero
      ? formatCategoryLabel(product.genero)
      : "No seleccionada"
    document.getElementById("editPreviewCasa").textContent = product.casa || product.casa || "No seleccionada"
  } catch (err) {
    // ignore preview set errors
  }

  editProductModalElement?.classList.add("active")
}

async function handleDeleteProduct(productId) {
  if (!canManageInventory()) {
    showToast("No tienes permiso para gestionar productos", "error")
    return
  }

  if (!confirm("¿Deseas eliminar este producto?")) return

  try {
    await requestJSON(ENDPOINTS.deleteProduct(productId), { method: "DELETE" })
    showToast("Producto eliminado correctamente")
    await fetchInventoryProducts(true)
    await fetchPromotions(false)
  } catch (error) {
    console.error("Error eliminando producto:", error)
    showToast(error.message || "No pudimos eliminar el producto", "error")
  }
}

function logout() {
  localStorage.removeItem("user")
  localStorage.removeItem("authToken")
  showToast("Sesión cerrada exitosamente")
  setTimeout(() => {
    window.location.href = "login.html"
  }, 800)
}

window.deleteOrder = deleteOrder
window.changeOrderStatus = changeOrderStatus
window.removeStaff = removeStaff
window.logout = logout
window.openEditProduct = openEditProduct
window.handleDeleteProduct = handleDeleteProduct

function resolvePromotionColors(colorKey) {
  const background = PROMOTION_BADGE_COLORS[colorKey] || PROMOTION_BADGE_COLORS.gold
  const textColor = colorKey === "gold" ? "#1a1a1a" : "#ffffff"
  return { background, textColor }
}

function isNotFoundError(error) {
  if (!error) return false
  if (error.status === 404) return true
  const message = (error.message || "").toString().toLowerCase()
  return message.includes("ruta no encontrada") || message.includes("not found")
}

function normalizePromotionRecord(record) {
  if (!record) return null

  const pickNumber = (value, fallback = 0) => {
    if (value === null || value === undefined) return fallback
    const numeric = Number(value)
    return Number.isFinite(numeric) ? numeric : fallback
  }

  const productId =
    pickNumber(record.productId ?? record.id ?? record.product_id ?? record.product?.id ?? record.productId, NaN)

  if (!Number.isFinite(productId)) {
    return null
  }

  const basePrice = pickNumber(
    record.basePrice ??
      record.price ??
      record.originalPrice ??
      record.price_original ??
      record.product?.price ??
      record.product?.basePrice ??
      0,
    0,
  )

  let promotionPriceValue =
    record.promotionPrice ??
    record.finalPrice ??
    record.price_promotion ??
    record.pricePromotion ??
    (record.price && basePrice && record.price < basePrice ? record.price : null)

  if (promotionPriceValue === null || promotionPriceValue === undefined) {
    promotionPriceValue = basePrice
  }
  const promotionPrice = pickNumber(promotionPriceValue, basePrice)

  let discountPercent =
    record.discountPercent ??
    record.percentage_promotion ??
    record.percentage_promotion ??
    record.percentaje ??
    record.discount ??
    null

  if (discountPercent === null || discountPercent === undefined) {
    discountPercent = basePrice > 0 ? Math.max(0, Math.round((1 - promotionPrice / basePrice) * 100)) : 0
  } else {
    discountPercent = pickNumber(discountPercent, 0)
  }

  const familiasArray = Array.isArray(record.familias)
    ? record.familias
    : record.familia
    ? [record.familia]
    : record.family
    ? [record.family]
    : []

  const imageUrl = record.imageUrl ?? record.image_url ?? record.image ?? record.product?.imageUrl ?? null

  return {
    productId,
    productName: record.productName || record.name || record.product_name || record.product?.name || "Producto",
    imageUrl,
    familias: familiasArray,
    genero: record.genero ?? record.category ?? record.product?.genero ?? null,
    basePrice,
    promotionPrice,
    discountPercent,
    badgeText: record.badgeText || "En Oferta",
    badgeColor: record.badgeColor || "gold",
    description: record.description || record.description_promotion || "",
    expiresAt: record.expiresAt || null,
    isActive: typeof record.isActive === "boolean" ? record.isActive : Boolean(record.is_promotion ?? true),
    isExpired: Boolean(record.isExpired),
    startsAt: record.startsAt || null,
  }
}

function setPromotionsList(records, backendMode) {
  promotionsState.backendMode = backendMode
  if (backendMode === "modern") {
    promotionsState.legacyNoticeShown = false
  }
  const normalized = Array.isArray(records) ? records.map(normalizePromotionRecord).filter(Boolean) : []
  promotionsState.list = normalized
  state.promotions = normalized
  renderPromotionsList()
  refreshPromotionProductOptions()
  updatePromotionPreview()
  updatePromotionFormCapabilities()

  if (backendMode === "legacy" && !promotionsState.legacyNoticeShown) {
    promotionsState.legacyNoticeShown = true
    showToast("Modo compatibilidad: el backend heredado no guarda badge ni fecha de expiración.", "error")
  }
}

function updatePromotionFormCapabilities() {
  const elements = promotionsState.elements
  if (!elements) return

  const metadataDisabled = promotionsState.backendMode === "legacy"
  const metadataFields = [elements.badgeText, elements.badgeColor, elements.expiresAt]

  metadataFields.forEach((field) => {
    if (field) {
      field.disabled = metadataDisabled
      field.classList.toggle("input-disabled", metadataDisabled)
    }
  })

  if (elements.formSubtitle) {
    if (!elements.formSubtitle.dataset.originalSubtitle) {
      elements.formSubtitle.dataset.originalSubtitle = elements.formSubtitle.textContent || ""
    }
    if (metadataDisabled) {
      elements.formSubtitle.textContent = "Selecciona un producto y define el descuento (modo legacy sin badge ni fecha)."
    } else {
      elements.formSubtitle.textContent = elements.formSubtitle.dataset.originalSubtitle
    }
  }

  if (elements.backendHint) {
    if (metadataDisabled) {
      elements.backendHint.textContent = "Modo legacy activo"
      elements.backendHint.classList.add("promotion-backend-hint--legacy")
    } else {
      elements.backendHint.textContent = ""
      elements.backendHint.classList.remove("promotion-backend-hint--legacy")
    }
  }
}

async function fetchPromotionsLegacy(showFeedback = true) {
  try {
    const data = await requestJSON(LEGACY_PROMOTION_ENDPOINTS.list)
    const legacy = Array.isArray(data?.promotions) ? data.promotions : Array.isArray(data) ? data : []
    setPromotionsList(legacy, "legacy")
  } catch (error) {
    console.error("Error cargando promociones (legacy):", error)
    if (showFeedback) {
      showToast(error.message || "No pudimos cargar las promociones legacy", "error")
    }
  }
}

async function createLegacyPromotion({ productId, price, percent, description }) {
  const payload = {
    id: productId,
    price_promotion: price,
    percentage_promotion: percent,
    description_promotion: description || "",
  }
  await requestJSON(LEGACY_PROMOTION_ENDPOINTS.create, { method: "POST", body: payload })
}

async function updateLegacyPromotion({ productId, price, percent, description }) {
  const payload = {
    id: productId,
    price_promotion: price,
    percengaje_promotion: percent,
    description_promotion: description || "",
  }
  await requestJSON(LEGACY_PROMOTION_ENDPOINTS.update, { method: "PUT", body: payload })
}

async function deleteLegacyPromotion(productId) {
  await requestJSON(LEGACY_PROMOTION_ENDPOINTS.remove, { method: "DELETE", body: { id: productId } })
}

function initPromotionsModule() {
  if (promotionsState.elements) {
    return
  }

  const form = document.getElementById("promotionForm")
  const listContainer = document.getElementById("promotionsList")

  if (!form || !listContainer) {
    return
  }

  const elements = {
    form,
    promotionsList: listContainer,
    productSelect: document.getElementById("promotionProductSelect"),
    productIdHidden: document.getElementById("promotionProductId"),
    originalPrice: document.getElementById("promotionOriginalPrice"),
    finalPrice: document.getElementById("promotionFinalPrice"),
    percentInput: document.getElementById("promotionPercent"),
    discountTypeRadios: Array.from(document.querySelectorAll('input[name="promotionDiscountType"]')),
    previewPrice: document.getElementById("promotionPreviewPrice"),
    previewOriginal: document.getElementById("promotionPreviewOriginal"),
    previewSavings: document.getElementById("promotionPreviewSavings"),
    previewPercent: document.getElementById("promotionPreviewPercent"),
    previewBadge: document.getElementById("promotionPreviewBadge"),
    description: document.getElementById("promotionDescription"),
    expiresAt: document.getElementById("promotionExpiresAt"),
    badgeText: document.getElementById("promotionBadgeText"),
    badgeColor: document.getElementById("promotionBadgeColor"),
    startsAt: document.getElementById("promotionStartsAt"), // Added startsAt
    resetBtn: document.getElementById("promotionResetBtn"),
    cancelEditBtn: document.getElementById("promotionCancelEditBtn"),
    submitBtn: document.getElementById("promotionSubmitBtn"),
    formTitle: document.getElementById("promotionFormTitle"),
    formSubtitle: document.getElementById("promotionFormSubtitle"),
    summaryActive: document.getElementById("promotionActiveCount"),
    summaryExpired: document.getElementById("promotionExpiredCount"),
    backendHint: document.getElementById("promotionBackendHint"),
  }

  promotionsState.elements = elements

  elements.form.addEventListener("submit", handlePromotionSubmit)
  elements.productSelect?.addEventListener("change", handlePromotionProductChange)
  elements.resetBtn?.addEventListener("click", () => resetPromotionForm("create"))
  elements.cancelEditBtn?.addEventListener("click", () => resetPromotionForm("create"))
  elements.badgeText?.addEventListener("input", updatePromotionPreview)
  elements.badgeColor?.addEventListener("change", updatePromotionPreview)
  elements.finalPrice?.addEventListener("input", updatePromotionPreview)
  elements.percentInput?.addEventListener("input", updatePromotionPreview)

  elements.discountTypeRadios.forEach((radio) => {
    radio.addEventListener("change", (event) => {
      setPromotionDiscountMode(event.target.value)
    })
  })

  resetPromotionForm("create")

  const filterChips = document.querySelectorAll("#promotionFilters .filter-chip")
  filterChips.forEach((chip) => {
    chip.addEventListener("click", () => {
      filterChips.forEach((c) => c.classList.remove("active"))
      chip.classList.add("active")
      promotionsState.currentFilter = chip.dataset.status
      renderPromotionsList()
    })
  })
}

function refreshPromotionProductOptions() {
  const elements = promotionsState.elements
  if (!elements?.productSelect) {
    return
  }

  const select = elements.productSelect
  const previousValue = select.value
  const editingId = promotionsState.editingProductId

  const createOption = document.createElement("option")
  createOption.value = ""
  createOption.textContent = "Selecciona un producto"

  const fragment = document.createDocumentFragment()
  fragment.appendChild(createOption)

  state.inventory.forEach((product) => {
    const option = document.createElement("option")
    option.value = product.id
    option.textContent = `${product.name} — ${formatCurrency(product.price)}`

    const activePromotion = promotionsState.list.find(
      (promotion) => Number(promotion.productId) === Number(product.id) && promotion.isActive,
    )

    if (activePromotion && Number(product.id) !== Number(editingId)) {
      option.disabled = true
      option.textContent += " (ya en promoción)"
    }

    fragment.appendChild(option)
  })

  select.innerHTML = ""
  select.appendChild(fragment)

  if (editingId) {
    select.value = String(editingId)
  } else if (previousValue) {
    select.value = previousValue
  }
}

function getPromotionProductById(productId) {
  return state.inventory.find((item) => Number(item.id) === Number(productId))
}

function updatePromotionSummary() {
  const elements = promotionsState.elements
  if (!elements?.summaryActive || !elements.summaryExpired) {
    return
  }

  const active = promotionsState.list.filter((promotion) => promotion.isActive && !promotion.isExpired).length
  const expired = promotionsState.list.filter((promotion) => promotion.isExpired).length

  elements.summaryActive.textContent = String(active)
  elements.summaryExpired.textContent = String(expired)
}

function renderPromotionsList() {
  const elements = promotionsState.elements
  if (!elements?.promotionsList) {
    return
  }

  const container = elements.promotionsList
  const now = new Date()

  // Calculate status for each promotion
  const processedList = promotionsState.list.map(promotion => {
      const startsAt = promotion.startsAt ? new Date(promotion.startsAt) : null
      const expiresAt = promotion.expiresAt ? new Date(promotion.expiresAt) : null
      
      // Use backend status if available, otherwise fallback to computed
      let status = promotion.status || 'active'
      
      // Fallback logic for legacy data or if status is missing
      if (!promotion.status) {
          if (promotion.isExpired || (expiresAt && expiresAt < now)) {
              status = 'finalizada' // Map 'expired' to 'finalizada'
          } else if (startsAt && startsAt > now) {
              status = 'programada'
          } else if (!promotion.isActive) {
              status = 'finalizada' // Inactive usually means finished/cancelled
          } else {
              status = 'activa'
          }
      }
      
      // Normalize status for filter comparison
      // Backend uses: 'programada', 'activa', 'finalizada'
      // Filter chips use: 'scheduled', 'active', 'expired' (need to align these)
      
      let computedStatus = 'active'
      if (status === 'programada') computedStatus = 'scheduled'
      if (status === 'finalizada') computedStatus = 'expired'
      if (status === 'activa') computedStatus = 'active'
      
      return { ...promotion, computedStatus, backendStatus: status }
  })

  // Filter list
  const filteredList = processedList.filter(promotion => {
      if (promotionsState.currentFilter === 'all') return true
      return promotion.computedStatus === promotionsState.currentFilter
  })

  if (!filteredList.length) {
    container.innerHTML = `
      <div class="promotion-empty-state">
        <p>No hay promociones ${promotionsState.currentFilter === 'all' ? '' : 'con este estado'}.</p>
        ${promotionsState.currentFilter === 'all' ? '<button class="btn btn-primary" type="button" onclick="startCreatePromotion()">Crear primera promoción</button>' : ''}
      </div>
    `
    updatePromotionSummary()
    return
  }

  container.innerHTML = filteredList
    .map((promotion) => {
      const product = getPromotionProductById(promotion.productId)
      const productName = product?.name || promotion.productName || `Producto #${promotion.productId}`
      const basePrice = Number(product?.price ?? promotion.basePrice ?? 0)
      const finalPrice = Number(
        promotion.promotionPrice !== null && promotion.promotionPrice !== undefined
          ? promotion.promotionPrice
          : basePrice,
      )
      const savings = Math.max(0, basePrice - finalPrice)
      const discountPercent = promotion.discountPercent ?? (basePrice > 0 ? Math.round((savings / basePrice) * 100) : 0)
      const families = product?.familias?.length ? product.familias : promotion.familias || []
      const badgeText = promotion.badgeText || "En Oferta"
      const badgeColor = promotion.badgeColor || "gold"
      const { background, textColor } = resolvePromotionColors(badgeColor)
      
      // Format dates with time
      const dateOptions = { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }
      const startsLabel = promotion.startsAt ? new Date(promotion.startsAt).toLocaleString('es-ES', dateOptions) : "Sin fecha"
      const expiresLabel = promotion.expiresAt ? new Date(promotion.expiresAt).toLocaleString('es-ES', dateOptions) : "Sin fecha"
      
      let statusLabel = "Activa"
      let statusClass = ""
      
      switch(promotion.computedStatus) {
          case 'expired': 
              statusLabel = "Finalizada"
              statusClass = "expired"
              break
          case 'scheduled':
              statusLabel = "Programada"
              statusClass = "scheduled"
              break
          case 'active':
              statusLabel = "Activa"
              break
      }
      
      const categoryLabel = formatCategoryLabel(product?.genero || promotion.genero)
      const description = promotion.description ? `“${promotion.description}”` : ""

      return `
        <article class="promotion-card ${statusClass}">
          <div class="promotion-card__badge">
            <span>-${Math.max(0, discountPercent)}%</span>
            <small>Descuento</small>
          </div>
          <div class="promotion-card__details">
            <h3 class="promotion-card__title">${productName}</h3>
            <div class="promotion-card__info">
              <span>Categoría: <strong>${categoryLabel}</strong></span>
              ${
                families.length
                  ? `<span>Familias: <strong>${families.map((family) => normalizeFamilyLabel(family)).join(", ")}</strong></span>`
                  : ""
              }
            </div>
              <div class="promotion-card__info">
                <span><strong>Inicio:</strong> ${startsLabel}</span>
                <span><strong>Fin:</strong> ${expiresLabel}</span>
              </div>
            <div class="promotion-card__info">
              <span>Precio oferta: <strong>${formatCurrency(finalPrice)}</strong></span>
              <span>Precio base: <strong>${formatCurrency(basePrice)}</strong></span>
              <span>Ahorro: <strong>${formatCurrency(savings)}</strong></span>
            </div>
            <div class="promotion-card__info">
              <span class="promotion-card__badge-text" style="background:${background};color:${textColor};">
                <span>Badge:</span>
                <strong>${badgeText}</strong>
              </span>
            </div>
            ${description ? `<p class="offers-offer-description">${description}</p>` : ""}
          </div>
          <div class="promotion-card__actions">
            <span class="promotion-card__status ${statusClass}">${statusLabel}</span>
            <button type="button" class="btn btn-secondary" onclick="editPromotion(${promotion.productId})">Editar</button>
            <button type="button" class="btn btn-secondary" onclick="deletePromotion(${promotion.productId})">Eliminar</button>
          </div>
        </article>
      `
    })
    .join("")

  updatePromotionSummary()
}

function setPromotionDiscountMode(mode) {
  promotionsState.discountMode = mode === "percentage" ? "percentage" : "price"
  const elements = promotionsState.elements
  elements?.discountTypeRadios?.forEach((radio) => {
    radio.checked = radio.value === promotionsState.discountMode
  })
  toggleDiscountFields()
  updatePromotionPreview()
}

function toggleDiscountFields() {
  const elements = promotionsState.elements
  if (!elements) {
    return
  }

  const priceField = elements.form.querySelector('[data-discount-field="price"]')
  const percentField = elements.form.querySelector('[data-discount-field="percentage"]')

  if (priceField) {
    priceField.style.display = promotionsState.discountMode === "price" ? "" : "none"
  }
  if (percentField) {
    percentField.style.display = promotionsState.discountMode === "percentage" ? "" : "none"
  }
}

function handlePromotionProductChange() {
  const elements = promotionsState.elements
  if (!elements?.productSelect) {
    return
  }

  const productId = Number(elements.productSelect.value)
  const product = getPromotionProductById(productId)

  promotionsState.currentBasePrice = Number(product?.price || 0)

  if (elements.originalPrice) {
    elements.originalPrice.value = product ? formatCurrency(product.price) : ""
  }

  updatePromotionPreview()
}

function updatePromotionPreview() {
  const elements = promotionsState.elements
  if (!elements) {
    return
  }

  const basePrice = Number(promotionsState.currentBasePrice || 0)
  const finalPriceValue = Number(elements.finalPrice?.value || 0)
  const percentValue = Number(elements.percentInput?.value || 0)
  const badgeText = elements.badgeText?.value?.trim() || "En Oferta"
  const badgeColor = elements.badgeColor?.value || "gold"
  const { background, textColor } = resolvePromotionColors(badgeColor)

  let displayPrice = basePrice
  let displayPercent = 0

  if (promotionsState.discountMode === "price" && Number.isFinite(finalPriceValue) && finalPriceValue > 0) {
    displayPrice = finalPriceValue
    displayPercent = basePrice > 0 ? Math.max(0, Math.round((1 - finalPriceValue / basePrice) * 100)) : 0
  } else if (promotionsState.discountMode === "percentage" && Number.isFinite(percentValue) && percentValue > 0) {
    displayPercent = percentValue
    displayPrice = basePrice > 0 ? Math.max(0, Math.round(basePrice * (1 - percentValue / 100))) : 0
  } else if (Number.isFinite(finalPriceValue) && finalPriceValue > 0) {
    displayPrice = finalPriceValue
    displayPercent = basePrice > 0 ? Math.max(0, Math.round((1 - finalPriceValue / basePrice) * 100)) : 0
  }

  const savings = Math.max(0, basePrice - displayPrice)

  if (elements.previewPrice) {
    elements.previewPrice.textContent = formatCurrency(displayPrice)
  }
  if (elements.previewOriginal) {
    elements.previewOriginal.textContent = formatCurrency(basePrice)
  }
  if (elements.previewSavings) {
    elements.previewSavings.textContent = formatCurrency(savings)
  }
  if (elements.previewPercent) {
    elements.previewPercent.textContent = `-${Math.max(0, displayPercent)}%`
  }
  if (elements.previewBadge) {
    elements.previewBadge.textContent = badgeText
    elements.previewBadge.style.background = background
    elements.previewBadge.style.color = textColor
  }
}

function resetPromotionForm(mode = "create") {
  const elements = promotionsState.elements
  if (!elements) {
    return
  }

  promotionsState.currentMode = mode
  promotionsState.editingProductId = null
  promotionsState.currentBasePrice = 0
  promotionsState.isSubmitting = false

  elements.form.dataset.mode = mode
  setPromotionDiscountMode("price")

  if (elements.productSelect) {
    elements.productSelect.disabled = mode === "edit"
    if (mode === "create") {
      elements.productSelect.value = ""
    }
  }

  if (elements.productIdHidden) {
    elements.productIdHidden.value = ""
  }

  if (elements.originalPrice) {
    elements.originalPrice.value = ""
  }

  if (elements.finalPrice) {
    elements.finalPrice.value = ""
  }

  if (elements.percentInput) {
    elements.percentInput.value = ""
  }

  if (elements.description) {
    elements.description.value = ""
  }

  if (elements.expiresAt) {
    elements.expiresAt.value = ""
  }

  if (elements.badgeText) {
    elements.badgeText.value = "En Oferta"
  }

  if (elements.badgeColor) {
    elements.badgeColor.value = "gold"
  }
  if (elements.startsAt) {
    elements.startsAt.value = ""
  }
  if (elements.expiresAt) {
    elements.expiresAt.value = ""
  }

  if (elements.cancelEditBtn) {
    elements.cancelEditBtn.style.display = "none"
    elements.cancelEditBtn.disabled = false
  }

  if (elements.submitBtn) {
    elements.submitBtn.disabled = false
    elements.submitBtn.textContent = "Guardar promoción"
  }

  if (elements.formTitle) {
    elements.formTitle.textContent = "Crear promoción"
  }

  if (elements.formSubtitle) {
    elements.formSubtitle.textContent = "Selecciona un producto y define el tipo de descuento"
  }

  elements.discountTypeRadios?.forEach((radio) => {
    radio.checked = radio.value === promotionsState.discountMode
  })

  refreshPromotionProductOptions()
  updatePromotionPreview()
  updatePromotionFormCapabilities()
}

function startCreatePromotion() {
  resetPromotionForm("create")
  promotionsState.elements?.productSelect?.focus()
}

function editPromotion(productId) {
  const promotion = promotionsState.list.find((item) => Number(item.productId) === Number(productId))
  if (!promotion) {
    showToast("No pudimos encontrar la promoción seleccionada", "error")
    return
  }

  const elements = promotionsState.elements
  if (!elements) {
    return
  }

  const product = getPromotionProductById(productId)
  promotionsState.currentMode = "edit"
  promotionsState.editingProductId = Number(productId)
  promotionsState.currentBasePrice = Number(product?.price ?? promotion.basePrice ?? 0)

  elements.form.dataset.mode = "edit"
  if (elements.productSelect) {
    elements.productSelect.disabled = true
    elements.productSelect.value = String(productId)
  }
  if (elements.productIdHidden) {
    elements.productIdHidden.value = String(productId)
  }
  if (elements.originalPrice) {
    elements.originalPrice.value = formatCurrency(promotionsState.currentBasePrice)
  }
  if (elements.finalPrice) {
    elements.finalPrice.value =
      promotion.promotionPrice !== null && promotion.promotionPrice !== undefined ? promotion.promotionPrice : ""
  }
  if (elements.percentInput) {
    elements.percentInput.value = promotion.discountPercent ?? ""
  }
  if (elements.description) {
    elements.description.value = promotion.description || ""
  }
  if (elements.startsAt) {
    elements.startsAt.value = promotion.startsAt ? promotion.startsAt.slice(0, 16) : ""
  }
  if (elements.expiresAt) {
    elements.expiresAt.value = promotion.expiresAt ? promotion.expiresAt.slice(0, 16) : ""
  }
  if (elements.badgeText) {
    elements.badgeText.value = promotion.badgeText || "En Oferta"
  }
  if (elements.badgeColor) {
    elements.badgeColor.value = promotion.badgeColor || "gold"
  }
  if (elements.cancelEditBtn) {
    elements.cancelEditBtn.style.display = "inline-flex"
    elements.cancelEditBtn.disabled = false
  }
  if (elements.submitBtn) {
    elements.submitBtn.disabled = false
    elements.submitBtn.textContent = "Actualizar promoción"
  }
  if (elements.formTitle) {
    elements.formTitle.textContent = "Editar promoción"
  }
  if (elements.formSubtitle) {
    elements.formSubtitle.textContent = "Actualiza los valores de la promoción y guarda los cambios"
  }

  const preferredMode =
    promotion.promotionPrice !== null && promotion.promotionPrice !== undefined
      ? "price"
      : promotion.discountPercent !== null && promotion.discountPercent !== undefined
      ? "percentage"
      : "price"

  setPromotionDiscountMode(preferredMode)
  refreshPromotionProductOptions()
  updatePromotionFormCapabilities()
}

async function handlePromotionSubmit(event) {
  event.preventDefault()

  const elements = promotionsState.elements
  if (!elements || promotionsState.isSubmitting) {
    return
  }

  const mode = elements.form.dataset.mode || "create"
  const selectedProductId =
    mode === "edit" ? promotionsState.editingProductId : Number(elements.productSelect?.value || 0)

  if (!selectedProductId) {
    showToast("Selecciona un producto para la promoción", "error")
    return
  }

  const finalPriceRaw = elements.finalPrice?.value
  const percentRaw = elements.percentInput?.value
  const finalPriceValue = finalPriceRaw ? Number(finalPriceRaw) : undefined
  const percentValue = percentRaw ? Number(percentRaw) : undefined

  if (promotionsState.discountMode === "price" && (!finalPriceValue || Number.isNaN(finalPriceValue))) {
    showToast("Ingresa un precio válido para la oferta", "error")
    return
  }

  if (promotionsState.discountMode === "percentage" && (!percentValue || Number.isNaN(percentValue))) {
    showToast("Ingresa un porcentaje de descuento válido", "error")
    return
  }

  const payload = {
    description: elements.description?.value?.trim() || "",
    badgeText: elements.badgeText?.value?.trim() || "En Oferta",
    badgeColor: elements.badgeColor?.value || "gold",
    startsAt: elements.startsAt?.value ? new Date(elements.startsAt.value).toISOString() : null,
    expiresAt: elements.expiresAt?.value ? new Date(elements.expiresAt.value).toISOString() : null,
  }

  if (finalPriceValue !== undefined) {
    payload.finalPrice = finalPriceValue
  }
  if (percentValue !== undefined) {
    payload.discountPercent = percentValue
  }

  if (mode === "create") {
    payload.productId = selectedProductId
  }

  promotionsState.isSubmitting = true
  if (elements.submitBtn) {
    elements.submitBtn.disabled = true
  }

  try {
    const inventoryProduct = getPromotionProductById(selectedProductId)
    const basePrice = promotionsState.currentBasePrice || Number(inventoryProduct?.price ?? 0)
    let resolvedFinalPrice = Number.isFinite(finalPriceValue) ? finalPriceValue : undefined
    let resolvedPercent = Number.isFinite(percentValue) ? percentValue : undefined

    if (promotionsState.backendMode === "legacy") {
      if (resolvedFinalPrice === undefined && resolvedPercent !== undefined && basePrice > 0) {
        resolvedFinalPrice = Math.max(1, Math.round(basePrice * (1 - resolvedPercent / 100)))
      }
      if ((resolvedPercent === undefined || !Number.isFinite(resolvedPercent)) && basePrice > 0 && resolvedFinalPrice) {
        resolvedPercent = Math.max(0, Math.round((1 - resolvedFinalPrice / basePrice) * 100))
      }
      if (!Number.isFinite(resolvedPercent)) {
        resolvedPercent = 0
      }
      if (Number.isFinite(resolvedPercent)) {
        resolvedPercent = Math.max(0, Math.min(99, resolvedPercent))
      }
      const safePrice = resolvedFinalPrice ?? basePrice
      const legacyPayload = {
        productId: selectedProductId,
        price: safePrice > 0 ? safePrice : 1,
        percent: resolvedPercent ?? 0,
        description: payload.description,
      }

      if (mode === "create") {
        await createLegacyPromotion(legacyPayload)
        showToast("Promoción creada (modo legacy)")
      } else {
        await updateLegacyPromotion(legacyPayload)
        showToast("Promoción actualizada (modo legacy)")
      }
    } else {
      if (mode === "create") {
        await requestJSON(ENDPOINTS.supervisor.promotions.create, { method: "POST", body: payload })
        showToast("Promoción creada correctamente")
      } else {
        await requestJSON(ENDPOINTS.supervisor.promotions.update(selectedProductId), { method: "PUT", body: payload })
        showToast("Promoción actualizada")
      }
    }

    await fetchPromotions(false)
    resetPromotionForm("create")
  } catch (error) {
    console.error("Error gestionando promoción:", error)
    showToast(error.message || "No pudimos guardar la promoción", "error")
  } finally {
    promotionsState.isSubmitting = false
    if (elements.submitBtn) {
      elements.submitBtn.disabled = false
    }
  }
}

async function deletePromotion(productId) {
  if (!confirm("¿Deseas eliminar esta promoción?")) {
    return
  }

  try {
    if (promotionsState.backendMode === "legacy") {
      await deleteLegacyPromotion(productId)
      showToast("Promoción eliminada (modo legacy)")
    } else {
      await requestJSON(ENDPOINTS.supervisor.promotions.remove(productId), { method: "DELETE" })
      showToast("Promoción eliminada")
    }
    if (promotionsState.editingProductId === Number(productId)) {
      resetPromotionForm("create")
    }
    await fetchPromotions(false)
  } catch (error) {
    console.error("Error eliminando promoción:", error)
    showToast(error.message || "No pudimos eliminar la promoción", "error")
  }
}

async function fetchPromotions(showFeedback = true) {
  if (!promotionsState.elements) {
    return
  }

  try {
    const data = await requestJSON(ENDPOINTS.supervisor.promotions.list)
    const promotions = Array.isArray(data?.promotions) ? data.promotions : []
    setPromotionsList(promotions, "modern")
  } catch (error) {
    if (isNotFoundError(error)) {
      await fetchPromotionsLegacy(showFeedback)
      return
    }
    console.error("Error cargando promociones:", error)
    if (showFeedback) {
      showToast(error.message || "No pudimos cargar las promociones", "error")
    }
  }
}

window.startCreatePromotion = startCreatePromotion
window.editPromotion = editPromotion
window.deletePromotion = deletePromotion

function normalizeGenero(value) {
  const normalized = (value || "unisex").toString().trim().toLowerCase()
  if (["men", "hombre", "masculino", "caballero"].includes(normalized)) return "men"
  if (["women", "mujer", "femenino", "femenina", "dama"].includes(normalized)) return "women"
  return "unisex"
}

function formatCategoryLabel(value) {
  const normalized = normalizeGenero(value)
  if (normalized === "men") return "Hombre"
  if (normalized === "women") return "Mujer"
  return "Unisex"
}
function normalizeFamilyLabel(value) {
  if (!value) return "General"
  const text = value.toString().trim()
  const normalized = text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()

  const mapping = {
    citricos: "Cítricos",
    floral: "Florales",
    florales: "Florales",
    orientales: "Orientales",
    oriental: "Orientales",
    amaderados: "Amaderados",
    amaderado: "Amaderados",
    frescos: "Frescos",
    fresco: "Frescos",
    aromaticos: "Aromáticos",
    aromatico: "Aromáticos",
    gourmand: "Gourmand",
    especiados: "Especiados",
    especiado: "Especiados",
  }

  return mapping[normalized] || text.charAt(0).toUpperCase() + text.slice(1)
}

// ADDED: Function to display staff data
function displayStaff() {
  loadStaffData() // Re-render the staff grid
}

// ADDED: toggleDescription function
function toggleDescription(productId, el) {
  const descElement = document.getElementById(`desc-${productId}`)
  if (!descElement) return

  // Prefer inline-style toggle if element has an inline display set (legacy inventory rows)
  const hasInlineDisplay = descElement.style && descElement.style.display !== ""
  let nowOpen = false

  if (hasInlineDisplay) {
    const wasHidden = descElement.style.display === "none"
    descElement.style.display = wasHidden ? "block" : "none"
    nowOpen = wasHidden
  } else {
    // Use class-based toggle for the animated reveal
    const isOpen = descElement.classList.contains("open")
    if (isOpen) descElement.classList.remove("open")
    else descElement.classList.add("open")
    nowOpen = !isOpen
  }

  // Update button text (try provided element first, then fallback search)
  const button = el || document.querySelector(`#desc-${productId} + .description-toggle, #desc-${productId} ~ .description-toggle, [onclick*="toggleDescription(${productId}"]`)
  if (button) {
    try {
      button.textContent = nowOpen ? "Ocultar descripción" : "Ver descripción"
    } catch (err) {
      // ignore
    }
  }
}

// expose to global scope for inline onclick handlers
window.toggleDescription = toggleDescription

// Discount Codes Module
const discountCodesState = {
    list: [],
    currentEditId: null,
    isSubmitting: false,
    currentFilter: 'all'
}

async function fetchDiscountCodes(showFeedback = true) {
    try {
        if (showFeedback) showToast("Cargando códigos de descuento...")
        console.log('Fetching discount codes from:', ENDPOINTS.supervisor.discountCodes.list)
        const response = await requestJSON(ENDPOINTS.supervisor.discountCodes.list)
        console.log('Discount codes response:', response)
        discountCodesState.list = response
        applyDiscountCodeFilters()
        if (showFeedback) showToast("Códigos de descuento actualizados")
    } catch (error) {
        console.error("Error al cargar códigos de descuento:", error)
        showToast("Error al cargar los códigos de descuento", "error")
        discountCodesState.list = [] // Set empty list on error
        applyDiscountCodeFilters() // Re-render to show empty state
    }
}

function applyDiscountCodeFilters() {
    let dataset = [...discountCodesState.list]
    const filter = discountCodesState.currentFilter

    if (filter === 'active') {
        dataset = dataset.filter(code => code.is_active)
    } else if (filter === 'inactive') {
        dataset = dataset.filter(code => !code.is_active)
    }

    renderDiscountCodesTable(dataset)
}

function renderDiscountCodesTable(list = discountCodesState.list) {
    const tbody = document.querySelector("#discountCodesTable tbody")
    const thead = document.querySelector("#discountCodesTable thead tr")
    
    // Ensure header matches columns
    if (thead && thead.children.length === 4) {
         thead.innerHTML = `
            <th>Código</th>
            <th>Descuento (%)</th>
            <th>Inicio</th>
            <th>Fin</th>
            <th>Estado</th>
            <th>Acciones</th>
         `
    }

    if (!tbody) return

    const formatDateLocal = (dateStr) => {
        if (!dateStr) return 'N/D'
        return new Date(dateStr).toLocaleString('es-CO', { 
            year: 'numeric', month: 'short', day: 'numeric', 
            hour: '2-digit', minute: '2-digit' 
        })
    }
    
    const getStatusBadge = (code) => {
        const now = new Date()
        const start = code.start_date ? new Date(code.start_date) : null
        const end = code.end_date ? new Date(code.end_date) : null
        
        if (!code.is_active && (!start || start > now)) {
             return '<span class="status-badge neutral">Programado</span>'
        }
        if (code.is_active) {
             return '<span class="status-badge success">Activo</span>'
        }
        if (!code.is_active && end && end < now) {
             return '<span class="status-badge error">Expirado</span>'
        }
        return '<span class="status-badge neutral">Inactivo</span>'
    }

    tbody.innerHTML = list.length ? list.map(code => `
        <tr>
            <td><strong>${code.code}</strong></td>
            <td>${code.percentage}%</td>
            <td>${formatDateLocal(code.start_date)}</td>
            <td>${formatDateLocal(code.end_date)}</td>
            <td>
                ${getStatusBadge(code)}
            </td>
            <td>
                <div class="table-actions">
                    <button class="btn btn-secondary" onclick="editDiscountCode('${String(code.id).replace(/'/g, "\\'")}')">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"></path>
                            <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"></path>
                        </svg>
                    </button>
                    <button class="btn btn-secondary" onclick="deleteDiscountCode('${String(code.id).replace(/'/g, "\\'")}')">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                            <polyline points="3 6 5 6 21 6"></polyline>
                            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                    </button>
                </div>
            </td>
        </tr>
    `).join('') : '<tr><td colspan="6" class="empty-state">No hay códigos de descuento</td></tr>'
}

function initDiscountCodesModule() {
    console.log('Initializing discount codes module...')
    const createBtn = document.getElementById('createDiscountCodeBtn')
    const modal = document.getElementById('discountCodeModal')
    const closeBtn = document.getElementById('closeDiscountCodeModal')
    const form = document.getElementById('discountCodeForm')
    console.log('Elements:', { createBtn, modal, closeBtn, form })

    if (!createBtn || !modal || !closeBtn || !form) {
        console.error('Missing required elements for discount codes module')
        return
    }

    createBtn.addEventListener('click', (e) => {
        e.preventDefault()
        console.log('Create button clicked')
        discountCodesState.currentEditId = null
        document.getElementById('discountCodeModalTitle').textContent = 'Nuevo Código de Descuento'
        document.getElementById('discountCodeSubmitBtn').textContent = 'Crear Código'
        form.reset()
        modal.classList.add('open')
        modal.style.display = 'flex'
    })

    closeBtn.addEventListener('click', () => {
        console.log('Close button clicked')
        modal.classList.remove('open')
        modal.style.display = 'none'
    })

    form.addEventListener('submit', handleDiscountCodeSubmit)
    
    // Filter listeners
    const filterChips = document.querySelectorAll('#discountCodeFilters .filter-chip')
    filterChips.forEach(chip => {
        chip.addEventListener('click', () => {
            filterChips.forEach(c => c.classList.remove('active'))
            chip.classList.add('active')
            discountCodesState.currentFilter = chip.dataset.status
            applyDiscountCodeFilters()
        })
    })

    // Initial load
    fetchDiscountCodes()
}

async function handleDiscountCodeSubmit(event) {
    event.preventDefault()
    console.log('Form submitted')
    
    if (discountCodesState.isSubmitting) return
    
    const form = event.target
    const submitBtn = form.querySelector('button[type="submit"]')
    const code = form.elements['code'].value
    const percentage = parseInt(form.elements['percentage'].value, 10)
    
    const startDate = form.elements['start_date'].value
    const endDate = form.elements['end_date'].value
    
    // Validaciones
    if (!code || code.trim().length === 0) {
        showToast("El código no puede estar vacío", "error")
        return
    }
    
    if (isNaN(percentage) || percentage < 1 || percentage > 100) {
        showToast("El porcentaje debe estar entre 1 y 100", "error")
        return
    }

    if (!startDate || !endDate) {
        showToast("Debes seleccionar fecha de inicio y fin", "error")
        return
    }

    if (new Date(startDate) >= new Date(endDate)) {
        showToast("La fecha de inicio debe ser anterior a la fecha de fin", "error")
        return
    }
    
    // Asegurarse de que estamos enviando exactamente lo que el backend espera
    const data = {
        code: code.trim().toUpperCase(),
        percentage: percentage,
        start_date: startDate.replace('T', ' '), // Format expected by backend logic if needed, or send ISO
        end_date: endDate.replace('T', ' ')
    }
    
    console.log('Submitting data:', data)
    
    try {
        discountCodesState.isSubmitting = true
        submitBtn.disabled = true
        
        const endpoint = discountCodesState.currentEditId 
            ? ENDPOINTS.supervisor.discountCodes.update(discountCodesState.currentEditId)
            : ENDPOINTS.supervisor.discountCodes.create
            
        console.log('Using endpoint:', endpoint)
        
        // const authToken = localStorage.getItem('authToken')
        // if (!authToken) {
        //     throw new Error('No hay sesión activa')
        // }
        const authToken = "mock-token"
        new Error('No hay sesión activa')
        
    // Pass the object directly and let requestJSON set Content-Type and stringify.
    await requestJSON(endpoint, {
      method: discountCodesState.currentEditId ? 'PUT' : 'POST',
      headers: {
        'Authorization': `Bearer ${authToken}`
      },
      body: data
    })
        
        document.getElementById('discountCodeModal').classList.remove('open')
        showToast(`Código de descuento ${discountCodesState.currentEditId ? 'actualizado' : 'creado'} correctamente`)
        fetchDiscountCodes(false)
        
    } catch (error) {
        console.error('Error al guardar código de descuento:', error)
        let errorMessage = 'Error al guardar el código de descuento'
        
        if (error.message.includes('400')) {
            errorMessage = 'El código ya existe o los datos son inválidos'
        } else if (error.message.includes('401')) {
            errorMessage = 'Sesión expirada. Por favor, vuelve a iniciar sesión'
            setTimeout(() => window.location.href = 'login.html', 2000)
        } else if (error.message.includes('403')) {
            errorMessage = 'No tienes permiso para realizar esta acción'
        }
        
        showToast(errorMessage, 'error')
    } finally {
        discountCodesState.isSubmitting = false
        submitBtn.disabled = false
    }
}

async function editDiscountCode(id) {
  console.log('editDiscountCode called with id:', id)
  // IDs may be numbers or strings depending on server serialization.
  // Normalize to string to reliably find the item.
  console.log('Current discountCodesState.list:', discountCodesState.list)
  const code = discountCodesState.list.find((c) => String(c.id) === String(id))
  console.log('Found code object for edit:', code)
  if (!code) {
    console.warn('editDiscountCode: no matching code found for id', id)
    return
  }

  discountCodesState.currentEditId = id
  document.getElementById('discountCodeModalTitle').textContent = 'Editar Código de Descuento'
  document.getElementById('discountCodeSubmitBtn').textContent = 'Guardar Cambios'

  const form = document.getElementById('discountCodeForm')
  // Use elements['name'] to be explicit and robust
  if (form && form.elements) {
    const codeField = form.elements['code']
    const percentageField = form.elements['percentage']
    const startField = form.elements['start_date']
    const endField = form.elements['end_date']
    
    if (codeField) codeField.value = code.code || ''
    if (percentageField) percentageField.value = code.percentage ?? ''
    
    const toDateTimeLocal = (dateStr) => {
        if (!dateStr) return ''
        const date = new Date(dateStr)
        date.setMinutes(date.getMinutes() - date.getTimezoneOffset())
        return date.toISOString().slice(0, 16)
    }

    if (startField) startField.value = toDateTimeLocal(code.start_date)
    if (endField) endField.value = toDateTimeLocal(code.end_date)
  }

  const modalEl = document.getElementById('discountCodeModal')
  if (modalEl) {
    modalEl.classList.add('open')
    modalEl.style.display = 'flex'
  }
}

async function deleteDiscountCode(id) {
  console.log('deleteDiscountCode called with id:', id)
    if (!confirm('¿Estás seguro de que deseas eliminar este código de descuento?')) return
    
    try {
    // Use the supervisor namespace where discountCodes endpoints are defined
    await requestJSON(ENDPOINTS.supervisor.discountCodes.delete(id), {
            method: 'DELETE'
        })
        showToast('Código de descuento eliminado correctamente')
        fetchDiscountCodes(false)
    } catch (error) {
        console.error('Error al eliminar código de descuento:', error)
        showToast('Error al eliminar el código de descuento', 'error')
    }
}

// Expose functions to window for event handlers
window.editDiscountCode = editDiscountCode
window.deleteDiscountCode = deleteDiscountCode
