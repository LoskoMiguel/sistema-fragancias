// Productos
const DEFAULT_PRODUCT_IMAGE = "https://placehold.co/400x500?text=Producto"
let products = []
let promotions = []
let promotionsLoaded = false

const PROMOTION_BADGE_COLORS = {
  gold: "#d4af37",
  red: "#dc2626",
  green: "#2d5016",
  blue: "#2563eb",
  black: "#111827",
}

function resolvePromotionColors(colorKey) {
  const background = PROMOTION_BADGE_COLORS[colorKey] || PROMOTION_BADGE_COLORS.gold
  const textColor = colorKey === "gold" ? "#1a1a1a" : "#ffffff"
  return { background, textColor }
}

function normalizeStorePromotion(record) {
  if (!record) return null

  const productId = Number(
    record.productId ?? record.id ?? record.product_id ?? record.product?.id ?? record.productId ?? NaN,
  )
  if (!Number.isFinite(productId)) {
    return null
  }

  const pickNumber = (value, fallback = 0) => {
    if (value === null || value === undefined) return fallback
    const numeric = Number(value)
    return Number.isFinite(numeric) ? numeric : fallback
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
    (record.price && basePrice && Number(record.price) < basePrice ? record.price : basePrice)

  const promotionPrice = pickNumber(promotionPriceValue, basePrice)

  let discountPercent =
    record.discountPercent ??
    record.percentage_promotion ??
    record.percentage_promotion ??
    (basePrice > 0 ? Math.max(0, Math.round((1 - promotionPrice / basePrice) * 100)) : 0)

  discountPercent = pickNumber(discountPercent, 0)

  const familias = Array.isArray(record.familias)
    ? record.familias
    : record.familia
    ? [record.familia]
    : record.family
    ? [record.family]
    : []

  const image = record.image ?? record.imageUrl ?? record.image_url ?? DEFAULT_PRODUCT_IMAGE

  return {
    productId,
    productName: record.productName || record.name || "Producto",
    promotionPrice,
    basePrice,
    discountPercent,
    badgeText: record.badgeText || "En Oferta",
    badgeColor: record.badgeColor || "gold",
    description: record.description || record.description_promotion || "",
    expiresAt: record.expiresAt || null,
    isActive: typeof record.isActive === "boolean" ? record.isActive : Boolean(record.is_promotion ?? true),
    isExpired: Boolean(record.isExpired),
    familias,
    genero: record.genero ?? record.category ?? null,
    image,
  }
}

function setStorePromotions(records) {
  promotions = Array.isArray(records) ? records.map(normalizeStorePromotion).filter(Boolean) : []
  promotionsLoaded = true
}

function isPrivateIp(host) {
  if (!host) {
    return false
  }

  if (host === "::1") {
    return true
  }

  if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) {
    return false
  }

  if (host.startsWith("10.") || host.startsWith("192.168.")) {
    return true
  }

  const secondOctet = Number.parseInt(host.split(".")[1], 10)
  return host.startsWith("172.") && secondOctet >= 16 && secondOctet <= 31
}

const REMOTE_API_BASE_URL = "http://127.0.0.1:3000"

function getApiBaseUrl() {
  if (typeof window.__API_BASE_URL__ === "string" && window.__API_BASE_URL__.trim()) {
    return window.__API_BASE_URL__.trim().replace(/\/$/, "")
  }

  return REMOTE_API_BASE_URL
}

const API_BASE_URL = getApiBaseUrl()
const PRODUCTS_ENDPOINT = `${API_BASE_URL.replace(/\/$/, "")}/products`

const LEGACY_PROMOTION_ENDPOINTS = {
  list: `${API_BASE_URL}/supervisor/promotions`,
}

const CATEGORY_LABELS = {
  men: "Hombre",
  women: "Mujer",
  unisex: "Unisex",
}

function stripDiacritics(value) {
  return value
    .toString()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
}

function normalizeKey(value) {
  return stripDiacritics(value).toLowerCase().trim()
}

const FAMILY_CANONICAL_MAP = new Map([
  ["citricos", "Cítricos"],
  ["citrico", "Cítricos"],
  ["florales", "Florales"],
  ["floral", "Florales"],
  ["orientales", "Orientales"],
  ["oriental", "Orientales"],
  ["amaderados", "Amaderados"],
  ["amaderado", "Amaderados"],
  ["frescos", "Frescos"],
  ["fresco", "Frescos"],
  ["aromaticos", "Aromáticos"],
  ["aromatico", "Aromáticos"],
  ["gourmand", "Gourmand"],
  ["especiados", "Especiados"],
  ["especiado", "Especiados"],
])

function toArrayValue(value) {
  if (value === undefined || value === null) {
    return []
  }
  if (Array.isArray(value)) {
    return value
  }
  if (typeof value === "string") {
    const trimmed = value.trim()
    if (!trimmed) {
      return []
    }
    if ((trimmed.startsWith("[") && trimmed.endsWith("]")) || (trimmed.startsWith("{") && trimmed.endsWith("}"))) {
      try {
        const parsed = JSON.parse(trimmed)
        if (Array.isArray(parsed)) {
          return parsed
        }
      } catch (err) {
        // ignore json parse errors, fallback to comma split
      }
    }
    return trimmed
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
  }
  return [value]
}

function normalizeCategory(value) {
  if (!value) {
    return "unisex"
  }

  const key = normalizeKey(value)

  if (["men", "hombre", "hombres", "masculino", "masculinos", "caballero", "caballeros", "male"].includes(key)) {
    return "men"
  }

  if (["women", "woman", "mujer", "mujeres", "femenino", "femenina", "damas", "dama", "female"].includes(key)) {
    return "women"
  }

  if (["unisex", "general"].includes(key)) {
    return "unisex"
  }

  return "unisex"
}

function normalizeFamily(value) {
  if (!value) {
    return "General"
  }

  const key = normalizeKey(value)
  const canonical = FAMILY_CANONICAL_MAP.get(key)
  if (canonical) {
    return canonical
  }
  const text = value.toString().trim()
  return text ? text : "General"
}

function normalizeFamilies(values) {
  const families = []
  const seen = new Set()
  toArrayValue(values).forEach((entry) => {
    const normalized = normalizeFamily(entry)
    if (!seen.has(normalized)) {
      seen.add(normalized)
      families.push(normalized)
    }
  })

  if (!families.length) {
    return ["General"]
  }

  return families
}

function normalizeProducts(apiProducts) {
  if (!Array.isArray(apiProducts)) {
    return []
  }

  return apiProducts.map((item, index) => {
    const rawPrice = Number(item.price)
    const rawOriginalPrice = Number(item.original_price ?? item.originalPrice)
    const rawRating = Number(item.rating)
    const rawReviews = Number(item.reviews)

    const basePrice = Number.isFinite(rawPrice) ? rawPrice : 0
    const originalPrice = Number.isFinite(rawOriginalPrice) ? rawOriginalPrice : null
    const rating = Number.isFinite(rawRating) && rawRating > 0 ? Math.min(5, Math.max(0, rawRating)) : 0
    const reviews = Number.isFinite(rawReviews) && rawReviews > 0 ? Math.floor(rawReviews) : 0

    const onSaleFlag =
      typeof item.on_sale === "boolean" ? item.on_sale : originalPrice !== null && originalPrice > basePrice

    const rawCategory = item.category ?? item.genero ?? item.gender
    const rawFamilies = item.familias ?? item.family ?? item.familia
    const families = normalizeFamilies(rawFamilies)

    return {
      id: item.id ?? index + 1,
      name: item.name || "Producto sin nombre",
      category: normalizeCategory(rawCategory),
      price: basePrice,
      basePrice,
      originalPrice,
      image: item.image || item.image_url || DEFAULT_PRODUCT_IMAGE,
      description: item.description || "Sin descripción disponible.",
      rating,
      reviews,
      family: families[0] || "General",
      families,
      onSale: onSaleFlag,
      promotion: null,
      promotionBadgeText: null,
      promotionBadgeColor: null,
    }
  })
}

function formatNumber(value) {
  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) {
    return "0"
  }
  return numericValue.toLocaleString("es-ES")
}

function formatPrice(value) {
  const numericValue = Number(value)
  if (!Number.isFinite(numericValue)) {
    return "$0,00"
  }
  return `$${numericValue.toLocaleString("es-ES", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function renderStars(ratingValue) {
  const numericRating = Number(ratingValue)
  if (!Number.isFinite(numericRating) || numericRating <= 0) {
    return "☆☆☆☆☆"
  }
  const fullStars = Math.floor(Math.min(5, Math.max(0, numericRating)))
  return "★".repeat(fullStars) + "☆".repeat(5 - fullStars)
}

function formatCategory(category) {
  if (!category) {
    return CATEGORY_LABELS.unisex
  }
  const key = category.toString().trim().toLowerCase()
  if (CATEGORY_LABELS[key]) {
    return CATEGORY_LABELS[key]
  }
  const text = category.toString()
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// Families Data
const families = [
  { name: "Cítricos", icon: "🍋", description: "Fragancias frescas y energizantes" },
  { name: "Florales", icon: "🌸", description: "Aromas delicados y románticos" },
  { name: "Orientales", icon: "🌙", description: "Esencias cálidas y exóticas" },
  { name: "Amaderados", icon: "🌲", description: "Notas terrestres y sofisticadas" },
  { name: "Frescos", icon: "💧", description: "Aromas limpios y revitalizantes" },
  { name: "Aromáticos", icon: "🌿", description: "Fragancias herbales y especiadas" },
  { name: "Gourmand", icon: "🍰", description: "Notas dulces y comestibles" },
  { name: "Especiados", icon: "🌶️", description: "Aromas intensos y picantes" },
]

// Estado global
let cart = JSON.parse(localStorage.getItem("cart")) || []
let wishlist = JSON.parse(localStorage.getItem("wishlist")) || []
let currentFilter = "all"
let currentSort = "default"
let productsLoaded = false
let currentPage = 1
let totalPages = 1
let isLoadingMore = false

// Inicializacion
document.addEventListener("DOMContentLoaded", () => {
  initHeader()
  initProfile()
  initSearch()
  initModals()
  initFamilias()
  initProductFilters()
  loadProducts()
  updateCartCount()
  updateWishlistCount()
  initBackToTop()
  initContactForm()
})

// Reduccion del header cuando haces un scroll :v
function initHeader() {
  const header = document.getElementById("header")

  if (header) {
    window.addEventListener("scroll", () => {
      if (window.scrollY > 100) {
        header.classList.add("scrolled")
      } else {
        header.classList.remove("scrolled")
      }
    })
  }

  // Menu
  const hamburger = document.getElementById("hamburger")
  const nav = document.getElementById("nav")

  if (hamburger && nav) {
    hamburger.addEventListener("click", () => {
      nav.classList.toggle("active")
    })
  }
}

// Menu desplegable del perfil
function initProfile() {
  const profileBtn = document.getElementById("profileBtn")
  const profileMenu = document.getElementById("profileMenu")
  const user = JSON.parse(localStorage.getItem("user"))
  const profileName = document.getElementById("profileName")
  const profileEmail = document.getElementById("profileEmail")
  const profileLinks = document.getElementById("profileLinks")

  if (!profileBtn || !profileMenu || !profileName || !profileEmail || !profileLinks) {
    return
  }

  if (user) {
    profileName.textContent = user.name
    profileEmail.textContent = user.email

    let profileLinksHTML = ""

    const role = (user.role || "").toLowerCase()
    if (role === "admin") {
      profileLinksHTML += `
        <a href="dashboard.html" class="profile-link">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="3" width="7" height="7"></rect>
            <rect x="14" y="3" width="7" height="7"></rect>
            <rect x="14" y="14" width="7" height="7"></rect>
            <rect x="3" y="14" width="7" height="7"></rect>
          </svg>
          Panel Administrador
        </a>
      `
    } else if (role === "supervisor") {
      profileLinksHTML += `
        <a href="dashboard_supervisor.html" class="profile-link">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <rect x="3" y="3" width="7" height="7"></rect>
            <rect x="14" y="3" width="7" height="7"></rect>
            <rect x="14" y="14" width="7" height="7"></rect>
            <rect x="3" y="14" width="7" height="7"></rect>
          </svg>
          Panel Supervisor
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

    profileLinks.innerHTML = profileLinksHTML
  } else {
    profileName.textContent = "Invitado"
    profileEmail.textContent = "Inicia sesión"
    profileLinks.innerHTML = `
      <a href="login.html" class="profile-link">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path>
          <polyline points="10 17 15 12 10 7"></polyline>
          <line x1="15" y1="12" x2="3" y2="12"></line>
        </svg>
        Iniciar Sesión
      </a>
      <a href="register.html" class="profile-link">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
          <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"></path>
          <circle cx="8.5" cy="7" r="4"></circle>
          <line x1="20" y1="8" x2="20" y2="14"></line>
          <line x1="23" y1="11" x2="17" y2="11"></line>
        </svg>
        Crear Cuenta
      </a>
    `
  }

  profileBtn.addEventListener("click", (e) => {
    e.stopPropagation()
    profileMenu.classList.toggle("active")
  })

  document.addEventListener("click", () => {
    profileMenu.classList.remove("active")
  })
}

function logout() {
  localStorage.removeItem("user")
  localStorage.removeItem("authToken")
  showToast("Sesión cerrada exitosamente")
  setTimeout(() => {
    window.location.reload()
  }, 1000)
}

// Buscar
function initSearch() {
  const searchBtn = document.getElementById("searchBtn")
  const searchBar = document.getElementById("searchBar")

  if (!searchBtn || !searchBar) {
    return
  }

  searchBtn.addEventListener("click", () => {
    searchBar.classList.toggle("active")
  })
}

// Modals
function initModals() {
  // Carrito Modal
  const cartBtn = document.getElementById("cartBtn")

  if (cartBtn) {
    cartBtn.addEventListener("click", () => {
      const user = JSON.parse(localStorage.getItem("user"))
      if (!user) {
        showToast("Debes iniciar sesión para usar el carrito", "error")
        setTimeout(() => {
          window.location.href = "login.html"
        }, 800)
        return
      }
      window.location.href = "cart.html"
    })
  }

  // Wishlist Modal
  const wishlistBtn = document.getElementById("wishlistBtn")
  const wishlistModal = document.getElementById("wishlistModal")
  const closeWishlist = document.getElementById("closeWishlist")

  if (wishlistBtn && wishlistModal && closeWishlist) {
    wishlistBtn.addEventListener("click", () => {
      wishlistModal.classList.add("active")
      loadWishlistItems()
    })

    closeWishlist.addEventListener("click", () => {
      wishlistModal.classList.remove("active")
    })
  }
  // Cerrar modal al hacer click fuera
  ;[wishlistModal].forEach((modal) => {
    if (!modal) {
      return
    }
    modal.addEventListener("click", (e) => {
      if (e.target === modal) {
        modal.classList.remove("active")
      }
    })
  })
}

// Familias Modal
function initFamilias() {
  const familiasBtn = document.getElementById("familiasBtn")
  const familiasModal = document.getElementById("familiasModal")
  const closeFamilias = document.getElementById("closeFamilias")
  const familiasGrid = document.getElementById("familiasGrid")

  // Cargar familias
  if (familiasGrid) {
    familiasGrid.innerHTML = families
      .map(
        (family) => `
        <div class="familia-card" onclick="filterByFamily('${family.name}')">
            <div class="familia-icon">${family.icon}</div>
            <h3>${family.name}</h3>
            <p>${family.description}</p>
        </div>
    `,
      )
      .join("")
  }

  if (familiasBtn && familiasModal) {
    familiasBtn.addEventListener("click", () => {
      familiasModal.classList.add("active")
    })
  }

  if (closeFamilias && familiasModal) {
    closeFamilias.addEventListener("click", () => {
      familiasModal.classList.remove("active")
    })
  }

  if (familiasModal) {
    familiasModal.addEventListener("click", (e) => {
      if (e.target === familiasModal) {
        familiasModal.classList.remove("active")
      }
    })
  }
}

function filterByFamily(family) {
  if (!productsLoaded) {
    showToast("Espera a que los productos carguen", "error")
    return
  }

  document.getElementById("familiasModal").classList.remove("active")
  document.getElementById("catalogo").scrollIntoView({ behavior: "smooth" })

  setTimeout(() => {
    const targetFamily = normalizeFamily(family)
    const filtered = products.filter((p) => (p.families || []).some((fam) => normalizeFamily(fam) === targetFamily))
    renderProducts(filtered, "catalogGrid")
    showToast(`Mostrando productos de la familia ${family}`)
  }, 500)
}

// Cargar productos
async function loadProducts(page = 1) {
  const catalogGrid = document.getElementById("catalogGrid")
  
  if (page === 1) {
    productsLoaded = false
    if (catalogGrid) {
      catalogGrid.innerHTML =
        '<p style="text-align: center; color: var(--gray); padding: 2rem;">Cargando productos...</p>'
    }
  } else {
    isLoadingMore = true
    updateLoadMoreButton()
  }

  try {
    const response = await fetch(`${PRODUCTS_ENDPOINT}?page=${page}&limit=20`)

    if (!response.ok) {
      throw new Error(`Error ${response.status}`)
    }

    const responseData = await response.json()
    
    // Handle both new paginated structure and potential legacy array
    const newProductsRaw = Array.isArray(responseData) ? responseData : (responseData.data || [])
    const meta = responseData.meta || { page: 1, totalPages: 1 }
    
    const newProducts = normalizeProducts(newProductsRaw)
    
    if (page === 1) {
      products = newProducts
    } else {
      products = [...products, ...newProducts]
    }
    
    currentPage = meta.page || page
    totalPages = meta.totalPages || 1
    
    await fetchPromotionsForStore()
    applyPromotionsToProducts()
    productsLoaded = true
    isLoadingMore = false

    filterProducts()
    loadOffers()
    renderLoadMoreButton()
  } catch (error) {
    console.error("Error cargando productos:", error)
    productsLoaded = false
    isLoadingMore = false
    if (page === 1 && catalogGrid) {
      catalogGrid.innerHTML =
        '<p style="text-align: center; color: #ff4d4d; padding: 2rem;">No pudimos cargar los productos. Intenta nuevamente más tarde.</p>'
    } else {
      showToast("Error cargando más productos", "error")
      updateLoadMoreButton()
    }
    const offersGrid = document.getElementById("offersGrid")
    if (offersGrid) {
      offersGrid.innerHTML = ""
    }
  }
}

function loadMoreProducts() {
  if (currentPage < totalPages && !isLoadingMore) {
    loadProducts(currentPage + 1)
  }
}

function renderLoadMoreButton() {
  let loadMoreContainer = document.getElementById("loadMoreContainer")
  
  if (!loadMoreContainer) {
    const catalogSection = document.getElementById("catalogo")
    const container = catalogSection ? catalogSection.querySelector(".container") : null
    if (container) {
      loadMoreContainer = document.createElement("div")
      loadMoreContainer.id = "loadMoreContainer"
      loadMoreContainer.style.textAlign = "center"
      loadMoreContainer.style.marginTop = "2rem"
      loadMoreContainer.style.paddingBottom = "2rem"
      container.appendChild(loadMoreContainer)
    }
  }

  if (!loadMoreContainer) return

  if (currentPage >= totalPages) {
    loadMoreContainer.innerHTML = ""
    return
  }

  updateLoadMoreButton()
}

function updateLoadMoreButton() {
  const loadMoreContainer = document.getElementById("loadMoreContainer")
  if (!loadMoreContainer) return

  if (isLoadingMore) {
    loadMoreContainer.innerHTML = `
      <button disabled style="background: var(--gray); color: white; border: none; padding: 12px 24px; border-radius: 8px; cursor: wait; font-weight: 600;">
        Cargando...
      </button>
    `
  } else {
    loadMoreContainer.innerHTML = `
      <button onclick="loadMoreProducts()" style="background: var(--gold); color: var(--black); border: none; padding: 12px 24px; border-radius: 8px; cursor: pointer; font-weight: 600; transition: transform 0.2s;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
        Cargar más productos
      </button>
    `
  }
}

async function fetchPromotionsForStore() {
  promotionsLoaded = false
  try {
    const response = await fetch(`${API_BASE_URL}/promotions`)
    if (response.status === 404) {
      await fetchLegacyPromotionsForStore()
      return
    }
    if (!response.ok) {
      throw new Error(`Error ${response.status}`)
    }
    const data = await response.json()
    const modernPromotions = Array.isArray(data?.promotions) ? data.promotions : []
    setStorePromotions(modernPromotions)
  } catch (error) {
    console.error("Error cargando promociones:", error)
    setStorePromotions([])
  }
}

async function fetchLegacyPromotionsForStore() {
  try {
    const headers = {}
    const token = localStorage.getItem("authToken")
    if (token) {
      headers.Authorization = `Bearer ${token}`
    }

    const response = await fetch(LEGACY_PROMOTION_ENDPOINTS.list, { headers })
    if (!response.ok) {
      throw new Error(`Error ${response.status}`)
    }
    const data = await response.json()
    const legacyPromotions = Array.isArray(data?.promotions) ? data.promotions : Array.isArray(data) ? data : []
    setStorePromotions(legacyPromotions)
  } catch (error) {
    console.error("Error cargando promociones legacy:", error)
    setStorePromotions([])
  }
}

function applyPromotionsToProducts() {
  if (!Array.isArray(products) || !products.length) {
    return
  }

  const promotionsMap = new Map(
    promotions
      .filter((promotion) => promotion && !promotion.isExpired && promotion.isActive)
      .map((promotion) => [String(promotion.productId), promotion]),
  )

  products = products.map((product) => {
    const promotion = promotionsMap.get(String(product.id))
    const basePrice = Number(product.basePrice ?? product.price ?? 0)

    if (!promotion) {
      return {
        ...product,
        price: basePrice,
        originalPrice:
          product.originalPrice && Number(product.originalPrice) > basePrice ? Number(product.originalPrice) : null,
        onSale: Boolean(product.originalPrice && Number(product.originalPrice) > basePrice),
        promotion: null,
        promotionBadgeText: null,
        promotionBadgeColor: null,
      }
    }

    const promoPrice =
      promotion.promotionPrice !== null && promotion.promotionPrice !== undefined
        ? Number(promotion.promotionPrice)
        : basePrice

    const discountPercent =
      promotion.discountPercent !== null && promotion.discountPercent !== undefined
        ? Number(promotion.discountPercent)
        : basePrice > 0
        ? Math.max(0, Math.round((1 - promoPrice / basePrice) * 100))
        : 0

    const badgeText = promotion.badgeText || "En Oferta"
    const badgeColor = promotion.badgeColor || "gold"

    return {
      ...product,
      price: promoPrice,
      originalPrice: basePrice,
      onSale: true,
      promotion: {
        ...promotion,
        promotionPrice: promoPrice,
        basePrice,
        discountPercent,
      },
      promotionBadgeText: badgeText,
      promotionBadgeColor: badgeColor,
    }
  })
}

function initProductFilters() {
  const filterButtons = document.querySelectorAll(".filter-btn")

  filterButtons.forEach((btn) => {
    btn.addEventListener("click", () => {
      filterButtons.forEach((b) => b.classList.remove("active"))
      btn.classList.add("active")
      currentFilter = btn.dataset.filter || "all"
      filterProducts()
    })
  })

  const sortSelect = document.getElementById("sortSelect")

  if (sortSelect) {
    sortSelect.addEventListener("change", (e) => {
      currentSort = e.target.value
      filterProducts()
    })
  }
}

function filterProducts() {
  if (!productsLoaded) {
    return
  }

  let filtered = [...products]

  if (currentFilter !== "all") {
    filtered = filtered.filter((p) => p.category === currentFilter)
  }

  // Ordenar xd
  if (currentSort === "price-asc") {
    filtered.sort((a, b) => a.price - b.price)
  } else if (currentSort === "price-desc") {
    filtered.sort((a, b) => b.price - a.price)
  } else if (currentSort === "name-asc") {
    filtered.sort((a, b) => a.name.localeCompare(b.name))
  } else if (currentSort === "rating") {
    filtered.sort((a, b) => b.rating - a.rating)
  }

  renderProducts(filtered, "catalogGrid")
}

// Cargar ofertas
function loadOffers() {
  const offersGrid = document.getElementById("offersGrid")
  if (!offersGrid) {
    return
  }

  if (!productsLoaded) {
    return
  }

  const activePromotions = promotions
    .filter((promotion) => promotion && promotion.isActive && !promotion.isExpired)
    .map((promotion) => {
      const product = products.find((p) => Number(p.id) === Number(promotion.productId))
      if (!product) return null

      const basePrice = Number(product.basePrice ?? promotion.basePrice ?? product.originalPrice ?? product.price ?? 0)
      const promotionPrice =
        promotion.promotionPrice !== null && promotion.promotionPrice !== undefined
          ? Number(promotion.promotionPrice)
          : basePrice
      const discountPercent =
        promotion.discountPercent !== null && promotion.discountPercent !== undefined
          ? Number(promotion.discountPercent)
          : basePrice > 0
          ? Math.max(0, Math.round((1 - promotionPrice / basePrice) * 100))
          : 0

      const badgeText = promotion.badgeText || product.promotionBadgeText || "En Oferta"
      const badgeColor = promotion.badgeColor || product.promotionBadgeColor || "gold"

      return {
        ...product,
        promotionPrice,
        basePrice,
        discountPercent,
        badgeText,
        badgeColor,
        expiresAt: promotion.expiresAt || null,
      }
    })
    .filter(Boolean)

  if (!activePromotions.length) {
    offersGrid.innerHTML =
      '<p style="text-align: center; color: var(--gray); padding: 2rem; grid-column: 1 / -1;">No hay ofertas disponibles por ahora.</p>'
    const sliderText = document.getElementById("ofertasSlideText")
    if (sliderText) {
      sliderText.textContent = "Descubre nuestras fragancias destacadas con nuevos lanzamientos cada semana."
    }
    return
  }

  const sliderText = document.getElementById("ofertasSlideText")
  if (sliderText) {
    sliderText.textContent = activePromotions
      .slice(0, 5)
      .map((item) => item.name)
      .join(" • ")
  }

  renderOfferProducts(activePromotions, "offersGrid")
}

function renderOfferProducts(offersList, containerId) {
  const container = document.getElementById(containerId)

  if (!container) {
    return
  }

  if (!Array.isArray(offersList) || offersList.length === 0) {
    container.innerHTML =
      '<p style="text-align: center; color: var(--gray); padding: 2rem; grid-column: 1 / -1;">No hay ofertas disponibles por ahora.</p>'
    return
  }

  container.innerHTML = offersList
    .map((product) => {
      const categoryLabel = formatCategory(product.category)
      const priceCurrent = formatPrice(product.promotionPrice ?? product.price)
      const baseAmount = Number(product.basePrice ?? product.originalPrice ?? product.price ?? 0)
      const currentAmount = Number(product.promotionPrice ?? product.price ?? 0)
      const showOriginal = baseAmount > currentAmount
      const priceOriginal = showOriginal ? formatPrice(baseAmount) : null
      const reviewsLabel = product.reviews ? `(${formatNumber(product.reviews)})` : "(0)"
      const familiesLabel =
        product.families && product.families.length ? product.families.join(", ") : normalizeFamily(product.family)

      const discount = Number.isFinite(product.discountPercent) ? Math.max(0, product.discountPercent) : 0

      const isInWishlist = wishlist.some((item) => item.id === product.id)
      const { background, textColor } = resolvePromotionColors(product.badgeColor || "gold")
      const expiresLabel = product.expiresAt ? new Date(product.expiresAt).toLocaleDateString("es-CO") : null

      return `
        <div class="product-card" style="background: var(--white); border-radius: 16px; overflow: hidden; box-shadow: 0 2px 12px rgba(212, 175, 55, 0.12); transition: all 0.3s ease; display: flex; flex-direction: column; position: relative; border: 3px solid rgba(212, 175, 55, 0.4);">
            <div class="product-image-container" style="position: relative; width: 100%; height: 280px; background: var(--off-white); overflow: hidden; display: flex; align-items: center; justify-content: center;">
                <img src="${product.image}" alt="${product.name}" style="width: 100%; height: 100%; object-fit: cover; transition: transform 0.4s ease;">
                <span style="position: absolute; top: 12px; right: 12px; background: ${background}; color: ${textColor}; padding: 8px 14px; border-radius: 8px; font-size: 0.85rem; font-weight: 700; z-index: 2; box-shadow: 0 4px 12px rgba(212, 175, 55, 0.3);">${product.badgeText || "En Oferta"} -${discount}%</span>
                
                <div style="position: absolute; inset: 0; background: rgba(0, 0, 0, 0); transition: background 0.3s ease; opacity: 0; display: flex; align-items: center; justify-content: center; gap: 12px; transition: opacity 0.3s ease;" class="product-overlay">
                    <button onclick="addToWishlist(${product.id})" style="width: 48px; height: 48px; background: var(--gold); border: none; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.3s ease; color: var(--black); font-weight: 600;" title="Agregar a favoritos" class="wishlist-btn">
                        ❤
                    </button>
                    <button onclick="viewProduct(${product.id})" style="width: 48px; height: 48px; background: var(--gold); border: none; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.3s ease; color: var(--black); font-size: 1.2rem;" title="Ver detalles">⊚</button>
                </div>
            </div>
            
            <div style="padding: 16px; flex: 1; display: flex; flex-direction: column; gap: 8px;">
                <div style="color: var(--gold); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 1.2px; font-weight: 700;">${categoryLabel}</div>
                <div style="color: var(--gray); font-size: 0.8rem; margin-bottom: 4px;">${familiesLabel}</div>
                <h3 style="font-family: 'Playfair Display', serif; font-size: 1.15rem; font-weight: 600; color: var(--black); margin: 0; line-height: 1.3; min-height: 2.45rem;">${product.name}</h3>
                
                <!-- Stars positioned above price -->
                <div style="display: flex; align-items: center; gap: 6px; font-size: 0.8rem; margin-top: 4px;">
                    <span style="color: var(--gold);">${renderStars(product.rating)}</span>
                    <span style="color: var(--gray);">${reviewsLabel}</span>
                </div>
                
                <div style="flex: 1;"></div>
                
                <div style="border-top: 1px solid rgba(212, 175, 55, 0.1); padding-top: 12px; display: flex; flex-direction: column; gap: 8px;">
                    <div>
                        <div style="font-size: 1.5rem; color: var(--gold); font-weight: 700;">${priceCurrent}</div>
                        ${
                          priceOriginal
                            ? `<div style=\"color: var(--gray); text-decoration: line-through; font-size: 0.85rem;\">${priceOriginal}</div>`
                            : ""
                        }
                        ${
                          expiresLabel
                            ? `<div style=\"font-size: 0.75rem; color: var(--gray); margin-top: 4px;\">Vence: ${expiresLabel}</div>`
                            : ""
                        }
                    </div>
                    <button onclick="addOfferToCart(${product.id})" style="background: linear-gradient(135deg, var(--gold), var(--gold-light)); color: var(--black); border: none; border-radius: 10px; padding: 10px 14px; font-weight: 700; cursor: pointer; transition: all 0.3s ease; font-size: 0.9rem; width: 100%; margin-top: 8px; text-align: center;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
                         Agregar
                    </button>
                </div>
            </div>
        </div>
    `
    })
    .join("")

  document.querySelectorAll(".product-card").forEach((card) => {
    card.addEventListener("mouseenter", function () {
      this.style.transform = "translateY(-8px)"
      this.style.boxShadow = "0 12px 28px rgba(212, 175, 55, 0.15)"
      const overlay = this.querySelector(".product-overlay")
      const img = this.querySelector("img")
      if (overlay) overlay.style.opacity = "1"
      if (overlay) overlay.style.background = "rgba(0, 0, 0, 0.3)"
      if (img) img.style.transform = "scale(1.08)"
    })
    card.addEventListener("mouseleave", function () {
      this.style.transform = "translateY(0)"
      this.style.boxShadow = "0 2px 12px rgba(212, 175, 55, 0.08)"
      const overlay = this.querySelector(".product-overlay")
      const img = this.querySelector("img")
      if (overlay) overlay.style.opacity = "0"
      if (overlay) overlay.style.background = "rgba(0, 0, 0, 0)"
      if (img) img.style.transform = "scale(1)"
    })
  })
}

function addToCart(productId) {
  const product = products.find((p) => p.id === productId)
  if (!product) {
    showToast("No pudimos agregar el producto al carrito", "error")
    return
  }

  const existingItem = cart.find((item) => item.id === productId)

  if (existingItem) {
    existingItem.quantity++
  } else {
    cart.push({ ...product, quantity: 1 })
  }

  localStorage.setItem("cart", JSON.stringify(cart))
  updateCartCount()
  showToast(`${product.name} agregado al carrito`)
}

function addOfferToCart(productId) {
  addToCart(productId)
}

function updateCartCount() {
  const count = cart.reduce((sum, item) => sum + item.quantity, 0)
  const cartCount = document.getElementById("cartCount")
  if (cartCount) {
    cartCount.textContent = count
  }
}

function loadCartItems() {
  const cartItems = document.getElementById("cartItems")
  const cartTotal = document.getElementById("cartTotal")

  if (cart.length === 0) {
    cartItems.innerHTML = '<p style="text-align: center; color: var(--gray); padding: 2rem;">Tu carrito está vacío</p>'
    cartTotal.textContent = "$0,00"
    return
  }

  const total = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)

  cartItems.innerHTML = cart
    .map(
      (item) => `
        <div style="display: flex; gap: 1rem; padding: 1rem; border-bottom: 1px solid rgba(212, 175, 55, 0.1);">
            <img src="${item.image}" alt="${item.name}" style="width: 80px; height: 80px; object-fit: cover; border-radius: 8px;">
            <div style="flex: 1;">
                <h4 style="color: var(--white); margin-bottom: 0.5rem;">${item.name}</h4>
                <p style="color: var(--gold); font-weight: 600;">${formatPrice(item.price)} x ${item.quantity}</p>
            </div>
            <button onclick="removeFromCart(${item.id})" style="background: none; border: none; color: var(--gray); cursor: pointer;">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                    <line x1="18" y1="6" x2="6" y2="18"></line>
                    <line x1="6" y1="6" x2="18" y2="18"></line>
                </svg>
            </button>
        </div>
    `,
    )
    .join("")

  cartTotal.textContent = formatPrice(total)
}

function removeFromCart(productId) {
  cart = cart.filter((item) => item.id !== productId)
  localStorage.setItem("cart", JSON.stringify(cart))
  updateCartCount()
  loadCartItems()
  showToast("Producto eliminado del carrito")
}

// Funciones de la whitlist
function addToWishlist(productId) {
  const product = products.find((p) => p.id === productId)
  if (!product) {
    showToast("No pudimos agregar este producto a favoritos", "error")
    return
  }

  if (wishlist.find((item) => item.id === productId)) {
    showToast("Este producto ya está en favoritos", "error")
    return
  }

  wishlist.push(product)
  localStorage.setItem("wishlist", JSON.stringify(wishlist))
  updateWishlistCount()
  showToast(`${product.name} agregado a favoritos`)
}

function updateWishlistCount() {
  const wishlistCount = document.getElementById("wishlistCount")
  if (wishlistCount) {
    wishlistCount.textContent = wishlist.length
  }
}

function loadWishlistItems() {
  const wishlistItems = document.getElementById("wishlistItems")

  if (wishlist.length === 0) {
    wishlistItems.innerHTML =
      '<div style="text-align: center; padding: 3rem; color: var(--gray);"><div style="font-size: 3rem; margin-bottom: 1rem;">💫</div><p style="font-size: 1.1rem;">No tienes favoritos todavía</p><p style="font-size: 0.9rem; margin-top: 0.5rem;">Explora el catálogo y agrega tus fragancias favoritas</p></div>'
    return
  }

  wishlistItems.innerHTML = `
    <div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(280px, 1fr)); gap: 2rem; padding: 1rem;">
      ${wishlist
        .map(
          (item, index) => `
        <div style="background: linear-gradient(135deg, var(--white), rgba(212, 175, 55, 0.02)); border: 2px solid rgba(212, 175, 55, 0.15); border-radius: 16px; overflow: hidden; transition: all 0.3s ease; display: flex; flex-direction: column; box-shadow: 0 4px 12px rgba(212, 175, 55, 0.05);" class="wishlist-card" onmouseenter="this.style.transform='translateY(-8px)'; this.style.boxShadow='0 12px 28px rgba(212, 175, 55, 0.2)'" onmouseleave="this.style.transform='translateY(0)'; this.style.boxShadow='0 4px 12px rgba(212, 175, 55, 0.05)'">
            <div style="position: relative; overflow: hidden; height: 240px; background: var(--off-white);">
                <img src="${item.image}" alt="${item.name}" style="width: 100%; height: 100%; object-fit: cover; transition: transform 0.4s ease;">
                <div style="position: absolute; top: 8px; right: 8px; background: var(--gold); color: var(--black); padding: 6px 12px; border-radius: 8px; font-size: 0.8rem; font-weight: 700;">❤ Favorito</div>
            </div>
            <div style="padding: 16px; flex: 1; display: flex; flex-direction: column; gap: 8px;">
                <div style="color: var(--gold); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 1.2px; font-weight: 700;">Categoría: ${formatCategory(item.category)}</div>
                <h3 style="font-family: 'Playfair Display', serif; font-size: 1.25rem; font-weight: 600; color: var(--black); margin: 0; line-height: 1.2;">${item.name}</h3>
                <p style="color: var(--gray); font-size: 0.85rem; margin: 0;">Familia: ${item.families && item.families.length ? item.families.join(", ") : normalizeFamily(item.family)}</p>
                
                <div style="display: flex; align-items: center; gap: 6px; margin-top: 4px;">
                    <span style="color: var(--gold); font-size: 0.9rem;">${renderStars(item.rating)}</span>
                    <span style="color: var(--gray); font-size: 0.8rem;">${item.reviews ? `${formatNumber(item.reviews)} reseñas` : "Sin reseñas"}</span>
                </div>
                
                <div style="flex: 1;"></div>
                
                <div style="border-top: 2px solid rgba(212, 175, 55, 0.1); padding-top: 12px; margin-top: 12px;">
                    <div style="display: flex; align-items: baseline; gap: 8px; margin-bottom: 12px;">
                        <span style="font-size: 1.8rem; color: var(--gold); font-weight: 700;">${formatPrice(item.price)}</span>
                        ${item.originalPrice ? `<span style="color: var(--gray); text-decoration: line-through; font-size: 0.9rem;">${formatPrice(item.originalPrice)}</span>` : ""}
                    </div>
                    <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
                        <button onclick="addToCart(${item.id})" style="background: var(--gold); color: var(--black); border: none; border-radius: 10px; padding: 10px; font-weight: 700; cursor: pointer; transition: all 0.3s ease; font-size: 0.9rem;" onmouseover="this.style.background='var(--gold-light)'" onmouseout="this.style.background='var(--gold)'">
                             Carrito
                        </button>
                        <button onclick="removeFromWishlist(${item.id})" style="background: var(--light-gray); color: var(--black); border: none; border-radius: 10px; padding: 10px; font-weight: 700; cursor: pointer; transition: all 0.3s ease; font-size: 0.9rem;" onmouseover="this.style.background='#d0d0d0'" onmouseout="this.style.background='var(--light-gray)'">
                            ✕ Eliminar
                        </button>
                    </div>
                </div>
            </div>
        </div>
    `,
        )
        .join("")}
    </div>
  `
}

function removeFromWishlist(productId) {
  wishlist = wishlist.filter((item) => item.id !== productId)
  localStorage.setItem("wishlist", JSON.stringify(wishlist))
  updateWishlistCount()
  loadWishlistItems()
  showToast("Producto eliminado de favoritos")
}

// Ver producto (modal)
function viewProduct(productId) {
  const product = products.find((p) => p.id === productId)
  if (!product) {
    showToast("Producto no disponible", "error")
    return
  }

  const modal = document.getElementById("productModal")
  const details = document.getElementById("productDetails")
  const categoryLabel = formatCategory(product.category)
  const ratingStars = renderStars(product.rating)
  const reviewsLabel = product.reviews ? `${formatNumber(product.reviews)} reseñas` : "Sin reseñas"
  const priceLabel = formatPrice(product.price)
  const originalPriceLabel = product.originalPrice ? formatPrice(product.originalPrice) : null
  const familiesLabel =
    product.families && product.families.length ? product.families.join(", ") : normalizeFamily(product.family)

  details.innerHTML = `
        <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 2rem;">
            <img src="${product.image}" alt="${product.name}" style="width: 100%; border-radius: 12px;">
            <div>
                <div style="color: var(--gold); font-size: 0.9rem; font-weight: 600; margin-bottom: 0.5rem;">${categoryLabel}</div>
                <div style="color: var(--gray); font-size: 0.85rem; margin-bottom: 0.75rem;">Familias: ${familiesLabel}</div>
                <h2 style="color: var(--white); margin-bottom: 1rem;">${product.name}</h2>
                <p style="color: var(--gray); margin-bottom: 1rem;">${product.description}</p>
                <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem;">
                    <div style="color: var(--gold);">${ratingStars}</div>
                    <span style="color: var(--gray);">${reviewsLabel}</span>
                </div>
                <div style="font-size: 2rem; color: var(--gold); font-weight: 700; margin-bottom: 0.5rem;">${priceLabel}</div>
                ${
                  originalPriceLabel
                    ? `<div style="color: var(--gray); text-decoration: line-through; margin-bottom: 1.5rem;">${originalPriceLabel}</div>`
                    : '<div style="margin-bottom: 1.5rem;"></div>'
                }
                <button class="btn btn-primary" onclick="addToCart(${product.id}); document.getElementById('productModal').classList.remove('active');">
                    Agregar al Carrito
                </button>
            </div>
        </div>
    `

  modal.classList.add("active")

  document.getElementById("closeProduct").onclick = () => {
    modal.classList.remove("active")
  }
}

// volver pa arriba :v
function initBackToTop() {
  const backToTop = document.getElementById("backToTop")

  if (!backToTop) {
    return
  }

  window.addEventListener("scroll", () => {
    if (window.scrollY > 500) {
      backToTop.classList.add("show")
    } else {
      backToTop.classList.remove("show")
    }
  })

  backToTop.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" })
  })
}

// contacto formulario :v
function initContactForm() {
  const form = document.getElementById("contactForm")

  if (!form) {
    return
  }

  form.addEventListener("submit", (e) => {
    e.preventDefault()
    showToast("Mensaje enviado exitosamente")
    form.reset()
  })
}

// Toast Notificacion :v
function showToast(message, type = "success") {
  const container = document.getElementById("toastContainer")
  const toast = document.createElement("div")
  toast.className = "toast"
  toast.innerHTML = `
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            ${
              type === "success"
                ? '<path d="M22 11.08V11a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline>'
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

// Función para renderizar productos
function renderProducts(productList, containerId) {
  const container = document.getElementById(containerId)

  if (!container) {
    return
  }

  if (!Array.isArray(productList) || productList.length === 0) {
    container.innerHTML =
      '<p style="text-align: center; color: var(--gray); padding: 2rem;">No hay productos disponibles por ahora.</p>'
    return
  }

  container.innerHTML = productList
    .map((product) => {
      const categoryLabel = formatCategory(product.category)
      const priceLabel = formatPrice(product.price)
      const originalPriceLabel =
        product.originalPrice && Number(product.originalPrice) > Number(product.price)
          ? formatPrice(product.originalPrice)
          : null
      const reviewsLabel = product.reviews ? `(${formatNumber(product.reviews)})` : "(0)"
      const familiesLabel =
        product.families && product.families.length ? product.families.join(", ") : normalizeFamily(product.family)

      const isInWishlist = wishlist.some((item) => item.id === product.id)
      const showPromotionBadge = Boolean(product.onSale && originalPriceLabel)
      const badgeText = product.promotionBadgeText || "En Oferta"
      const badgeColor = product.promotionBadgeColor || "gold"
      const { background, textColor } = resolvePromotionColors(badgeColor)

      return `
        <div class="product-card" style="background: var(--white); border-radius: 16px; overflow: hidden; box-shadow: 0 2px 12px rgba(212, 175, 55, 0.08); transition: all 0.3s ease; display: flex; flex-direction: column; position: relative; border: 2px solid var(--gold);">
            <div class="product-image-container" style="position: relative; width: 100%; height: 280px; background: var(--off-white); overflow: hidden; display: flex; align-items: center; justify-content: center;">
                <img src="${product.image}" alt="${product.name}" style="width: 100%; height: 100%; object-fit: cover; transition: transform 0.4s ease;">
                ${
                  showPromotionBadge
                    ? `<span style="position: absolute; top: 12px; right: 12px; background: ${background}; color: ${textColor}; padding: 8px 14px; border-radius: 8px; font-size: 0.85rem; font-weight: 700; z-index: 2;">${badgeText}</span>`
                    : ""
                }
                
                <div style="position: absolute; inset: 0; background: rgba(0, 0, 0, 0); transition: background 0.3s ease; opacity: 0; display: flex; align-items: center; justify-content: center; gap: 12px; transition: opacity 0.3s ease;" class="product-overlay">
                    <button onclick="addToWishlist(${product.id})" style="width: 48px; height: 48px; background: var(--gold); border: none; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.3s ease; color: var(--black); font-weight: 600;" title="Agregar a favoritos" class="wishlist-btn">
                        ❤
                    </button>
                    <button onclick="viewProduct(${product.id})" style="width: 48px; height: 48px; background: var(--gold); border: none; border-radius: 50%; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: all 0.3s ease; color: var(--black); font-size: 1.2rem;" title="Ver detalles">⊚</button>
                </div>
            </div>
            
            <div style="padding: 16px; flex: 1; display: flex; flex-direction: column; gap: 8px;">
                <div style="color: var(--gold); font-size: 0.75rem; text-transform: uppercase; letter-spacing: 1.2px; font-weight: 700;">${categoryLabel}</div>
                <div style="color: var(--gray); font-size: 0.8rem; margin-bottom: 4px;">${familiesLabel}</div>
                <h3 style="font-family: 'Playfair Display', serif; font-size: 1.15rem; font-weight: 600; color: var(--black); margin: 0; line-height: 1.3; min-height: 2.45rem;">${product.name}</h3>
                
                <!-- Stars positioned above price for consistency -->
                <div style="display: flex; align-items: center; gap: 6px; font-size: 0.8rem; margin-top: 4px;">
                    <span style="color: var(--gold);">${renderStars(product.rating)}</span>
                    <span style="color: var(--gray);">${reviewsLabel}</span>
                </div>
                
                <div style="flex: 1;"></div>
                
        <div style="border-top: 1px solid rgba(212, 175, 55, 0.1); padding-top: 12px; display: flex; flex-direction: column; gap: 8px;">
          <div>
            <div style="font-size: 1.5rem; color: var(--gold); font-weight: 700;">${priceLabel}</div>
            ${originalPriceLabel ? `<div style=\"color: var(--gray); text-decoration: line-through; font-size: 0.85rem;\">${originalPriceLabel}</div>` : ""}
          </div>
          <button onclick="addToCart(${product.id})" style="background: linear-gradient(135deg, var(--gold), var(--gold-light)); color: var(--black); border: none; border-radius: 10px; padding: 10px 14px; font-weight: 700; cursor: pointer; transition: all 0.3s ease; font-size: 0.9rem; width: 100%; margin-top: 8px; text-align: center;" onmouseover="this.style.transform='scale(1.05)'" onmouseout="this.style.transform='scale(1)'">
             Agregar
          </button>
        </div>
            </div>
        </div>
    `
    })
    .join("")

  document.querySelectorAll(".product-card").forEach((card) => {
    card.addEventListener("mouseenter", function () {
      this.style.transform = "translateY(-8px)"
      this.style.boxShadow = "0 12px 28px rgba(212, 175, 55, 0.15)"
      const overlay = this.querySelector(".product-overlay")
      const img = this.querySelector("img")
      if (overlay) overlay.style.opacity = "1"
      if (overlay) overlay.style.background = "rgba(0, 0, 0, 0.3)"
      if (img) img.style.transform = "scale(1.08)"
    })
    card.addEventListener("mouseleave", function () {
      this.style.transform = "translateY(0)"
      this.style.boxShadow = "0 2px 12px rgba(212, 175, 55, 0.08)"
      const overlay = this.querySelector(".product-overlay")
      const img = this.querySelector("img")
      if (overlay) overlay.style.opacity = "0"
      if (overlay) overlay.style.background = "rgba(0, 0, 0, 0)"
      if (img) img.style.transform = "scale(1)"
    })
  })
}
