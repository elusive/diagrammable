import Constants from '../constants'

// Shared pan/zoom state for the diagram preview. It lives outside of React so the
// toolbar buttons, the mouse handlers and the re-rendered SVG all agree on it.
export const ZOOM_MIN = 0.1
export const ZOOM_MAX = 8

const state = { zoom: 1, x: 0, y: 0 }

const clampZoom = (z) => Math.min(Math.max(ZOOM_MIN, z), ZOOM_MAX)

// Applies the current transform; call again after the SVG is re-rendered.
export const applyTransform = () => {
    const svg = document.getElementById(Constants.SvgId)
    if (!svg) return
    svg.style.transformOrigin = '0 0'
    svg.style.transform = `translate(${state.x}px, ${state.y}px) scale(${state.zoom})`
}

export const reset = () => {
    state.zoom = 1
    state.x = 0
    state.y = 0
    applyTransform()
}

export const panBy = (dx, dy) => {
    state.x += dx
    state.y += dy
    applyTransform()
}

// Zooms by a factor, keeping the point (cx, cy) fixed. The point is in pixels
// relative to the SVG's untransformed top-left corner (defaults to that corner).
export const zoomBy = (factor, cx = 0, cy = 0) => {
    const next = clampZoom(state.zoom * factor)
    const ratio = next / state.zoom
    state.x = cx - (cx - state.x) * ratio
    state.y = cy - (cy - state.y) * ratio
    state.zoom = next
    applyTransform()
}
