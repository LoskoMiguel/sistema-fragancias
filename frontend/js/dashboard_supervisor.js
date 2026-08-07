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
  products: `${API_BASE_URL}/products`,
  addProduct: `${API_BASE_URL}/supervisor/add_product`,
  updateProduct: (id) => `${API_BASE_URL}/supervisor/update_product/${id}`,
  deleteProduct: (id) => `${API_BASE_URL}/supervisor/delete_product/${id}`,
}

const authToken = localStorage.getItem("authToken")

function checkAuth() {
  const user = JSON.parse(localStorage.getItem("user"))

  if (!user || !authToken) {
    window.location.href = "login.html"
    return null
  }

  const role = String(user.role || "").toLowerCase()
  if (role !== "supervisor" && role !== "admin") {
    window.location.href = "index.html"
    return null
  }

  return { ...user, role }
}

const currentUser = checkAuth()

const state = {
  inventory: [],
}

let currentSearch = ""
let currentCategory = ""
let isSubmittingProduct = false

let addProductModalElement = null
let editProductModalElement = null
let addProductFormElement = null
let editProductFormElement = null
let addProductFamiliasSelect = null
let editProductFamiliasSelect = null
let editProductGeneroSelect = null
let addProductImageInput = null
let editProductImageInput = null
let addProductPreviewImage = null
let editProductPreviewImage = null
let addProductPreviewFamilies = null
let editProductPreviewFamilies = null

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
      // ignore parse errors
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
    name: item.name || "Producto sin nombre",
    description: item.description || "Sin descripción disponible.",
    genero: normalizeGenero(generoRaw),
    generoRaw: generoRaw.toString().trim().toLowerCase(),
    familias: parseFamilias(item.familias || item.family || item.familia),
    price: Number(item.price) || 0,
    imageUrl: item.image_url || item.image || DEFAULT_PRODUCT_IMAGE,
    createdAt: item.created_at ? new Date(item.created_at).toISOString() : null,
  }
}

async function requestJSON(url, options = {}) {
  const config = {
    method: options.method || "GET",
    headers: new Headers(options.headers || {}),
  }

  if (!config.headers.has("Content-Type") && options.body !== undefined && !(options.body instanceof FormData)) {
    config.headers.set("Content-Type", "application/json")
  }

  if (authToken && !config.headers.has("Authorization")) {
    config.headers.set("Authorization", `Bearer ${authToken}`)
  }

  if (options.body !== undefined) {
    config.body =
      config.headers.get("Content-Type") === "application/json" && !(options.body instanceof FormData)
        ? JSON.stringify(options.body)
        : options.body
  }

  const response = await fetch(url, config)
  const text = await response.text()
  let data = {}

  if (text) {
    try {
      data = JSON.parse(text)
    } catch (err) {
      data = {}
    }
  }

  if (!response.ok) {
    const errorMessage = data?.error || data?.message || `Error ${response.status}`
    const error = new Error(errorMessage)
    error.status = response.status
    error.payload = data
    throw error
  }

  return data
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
    }
    reader.readAsDataURL(source)
  } else if (typeof source === "string" && source) {
    imgElement.src = source
  } else {
    imgElement.src = fallbackUrl
  }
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

async function fetchInventoryProducts(showFeedback = true) {
  try {
    const responseData = await requestJSON(ENDPOINTS.products)
    const data = Array.isArray(responseData) ? responseData : (responseData.data || [])
    state.inventory = Array.isArray(data) ? data.map(normalizeInventoryProduct) : []
    applyInventoryFilters()
  } catch (error) {
    console.error("Error cargando inventario:", error)
    if (showFeedback) {
      showToast(error.message || "No pudimos cargar los productos", "error")
    }
  }
}

function applyInventoryFilters() {
  let dataset = [...state.inventory]

  if (currentCategory) {
    dataset = dataset.filter((product) => product.genero === currentCategory)
  }

  if (currentSearch) {
    dataset = dataset.filter(
      (product) =>
        product.name.toLowerCase().includes(currentSearch) ||
        product.description.toLowerCase().includes(currentSearch) ||
        renderFamilyChipsHTML(product.familias, "")
          .replace(/<[^>]*>/g, "")
          .toLowerCase()
          .includes(currentSearch),
    )
  }

  renderInventoryTable(dataset)
}

function renderInventoryTable(productsList) {
  const tbody = document.getElementById("inventoryTableBody")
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
                    <p style="margin-bottom: 0.25rem;">${product.name}</p>
                    <p style="color: var(--gray); font-size: 0.85rem;">${product.description}</p>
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
                <div class="table-actions">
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
                </div>
            </td>
        </tr>
    `,
    )
    .join("")
}

function setupInventoryFilters() {
  const searchInput = document.getElementById("productSearch")
  const categoryFilter = document.getElementById("productCategoryFilter")

  searchInput?.addEventListener("input", (event) => {
    currentSearch = event.target.value.toLowerCase()
    applyInventoryFilters()
  })

  categoryFilter?.addEventListener("change", (event) => {
    currentCategory = event.target.value
    applyInventoryFilters()
  })
}

function initModals() {
  addProductModalElement = document.getElementById("addProductModal")
  editProductModalElement = document.getElementById("editProductModal")
  addProductFormElement = document.getElementById("addProductForm")
  editProductFormElement = document.getElementById("editProductForm")
  addProductFamiliasSelect = document.getElementById("productFamilias")
  editProductFamiliasSelect = document.getElementById("editProductFamilias")
  editProductGeneroSelect = document.getElementById("editProductGenero")
  addProductImageInput = document.getElementById("productImage")
  editProductImageInput = document.getElementById("editProductImage")
  addProductPreviewImage = document.getElementById("addProductPreviewImage")
  editProductPreviewImage = document.getElementById("editProductPreviewImage")
  addProductPreviewFamilies = document.getElementById("addProductPreviewFamilies")
  editProductPreviewFamilies = document.getElementById("editProductPreviewFamilies")

  const addProductBtn = document.getElementById("addProductBtn")
  const closeAddProductModal = document.getElementById("closeAddProductModal")
  const closeEditProductModal = document.getElementById("closeEditProductModal")

  addProductBtn?.addEventListener("click", () => {
    addProductFormElement?.reset()
    resetProductPreview("add")
    addProductModalElement?.classList.add("active")
  })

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
    updatePreviewImageFromSource(addProductPreviewImage, addProductImageInput.files[0], DEFAULT_PRODUCT_IMAGE)
  })

  editProductImageInput?.addEventListener("change", () => {
    const fallback = editProductPreviewImage?.dataset.original || DEFAULT_PRODUCT_IMAGE
    updatePreviewImageFromSource(editProductPreviewImage, editProductImageInput.files[0], fallback)
  })

  addProductFamiliasSelect?.addEventListener("change", () => {
    const selected = Array.from(addProductFamiliasSelect.selectedOptions).map((option) => option.value)
    renderFamilyChips(addProductPreviewFamilies, selected, "Sin familias seleccionadas")
  })

  editProductFamiliasSelect?.addEventListener("change", () => {
    const selected = Array.from(editProductFamiliasSelect.selectedOptions).map((option) => option.value)
    renderFamilyChips(editProductPreviewFamilies, selected, "Sin familias seleccionadas")
  })

  addProductFormElement?.addEventListener("submit", async (event) => {
    event.preventDefault()
    if (isSubmittingProduct) return
    isSubmittingProduct = true

    try {
      const familias = addProductFamiliasSelect
        ? Array.from(addProductFamiliasSelect.selectedOptions).map((option) => option.value)
        : []

      const formData = new FormData()
      formData.append("name", document.getElementById("productName").value.trim())
      formData.append("description", document.getElementById("productDescription").value.trim())
      formData.append("price", document.getElementById("productPrice").value)
      formData.append("genero", document.getElementById("productGenero").value)
      formData.append("familias", familias.join(","))

      const imageFile = addProductImageInput?.files?.[0]
      if (imageFile) {
        formData.append("image", imageFile)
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

  editProductFormElement?.addEventListener("submit", async (event) => {
    event.preventDefault()
    if (isSubmittingProduct) return
    isSubmittingProduct = true

    try {
      const productId = document.getElementById("editProductId").value
      if (!productId) throw new Error("Producto no encontrado")

      const familias = editProductFamiliasSelect
        ? Array.from(editProductFamiliasSelect.selectedOptions).map((option) => option.value)
        : []

      const formData = new FormData()
      formData.append("name", document.getElementById("editProductName").value.trim())
      formData.append("description", document.getElementById("editProductDescription").value.trim())
      formData.append("price", document.getElementById("editProductPrice").value)
      formData.append("genero", editProductGeneroSelect.value)
      formData.append("familias", familias.join(","))

      const newImage = editProductImageInput?.files?.[0]
      if (newImage) {
        formData.append("image", newImage)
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

  ;[addProductModalElement, editProductModalElement].forEach((modal) => {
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

function openEditProduct(productId) {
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
    editProductGeneroSelect.value = product.genero
  }

  if (editProductFamiliasSelect) {
    const normalized = new Set(product.familias.map((item) => item.toString().toLowerCase()))
    Array.from(editProductFamiliasSelect.options).forEach((option) => {
      option.selected = normalized.has(option.value.toLowerCase())
    })
  }

  if (editProductImageInput) {
    editProductImageInput.value = ""
  }

  resetProductPreview("edit", product)
  editProductModalElement?.classList.add("active")
}

async function handleDeleteProduct(productId) {
  if (!confirm("¿Deseas eliminar este producto?")) return

  try {
    await requestJSON(ENDPOINTS.deleteProduct(productId), { method: "DELETE" })
    showToast("Producto eliminado correctamente")
    await fetchInventoryProducts(true)
  } catch (error) {
    console.error("Error eliminando producto:", error)
    showToast(error.message || "No pudimos eliminar el producto", "error")
  }
}

function setupRealTimeUpdates() {
  setInterval(() => {
    fetchInventoryProducts(false)
  }, 60000)
}

document.addEventListener("DOMContentLoaded", () => {
  if (!currentUser) return

  const headerTitle = document.querySelector(".header-title h1")
  const headerSubtitle = document.querySelector(".header-title p")
  if (headerSubtitle) {
    headerSubtitle.textContent = `Sesión iniciada como ${currentUser.name}`
  }

  const logoutBtn = document.getElementById("logoutBtn")
  logoutBtn?.addEventListener("click", logout)

  setupInventoryFilters()
  initModals()
  fetchInventoryProducts(true)
  setupRealTimeUpdates()
})

window.openEditProduct = openEditProduct
window.handleDeleteProduct = handleDeleteProduct

function logout() {
  localStorage.removeItem("user")
  localStorage.removeItem("authToken")
  showToast("Sesión cerrada exitosamente")
  setTimeout(() => {
    window.location.href = "login.html"
  }, 800)
}

window.logout = logout
