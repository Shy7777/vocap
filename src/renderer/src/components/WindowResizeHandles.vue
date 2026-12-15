<script setup lang="ts">
import { onUnmounted, ref } from 'vue'

type Edge = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se'

const MIN_W = 390
const MIN_H = 500
const MAX_W = 860
const MAX_H = 980
const DEFAULT_W = 420
const DEFAULT_H = 640

const CURSOR_MAP: Record<Edge, string> = {
  n: 'ns-resize',
  s: 'ns-resize',
  e: 'ew-resize',
  w: 'ew-resize',
  nw: 'nwse-resize',
  se: 'nwse-resize',
  ne: 'nesw-resize',
  sw: 'nesw-resize'
}

interface ResizeSession {
  edge: Edge
  sx: number
  sy: number
  startX: number
  startY: number
  startW: number
  startH: number
  rightEdge: number
  bottomEdge: number
  maxW: number
  maxH: number
  ready: boolean
  active: boolean
  lastRect: { x: number; y: number; width: number; height: number } | null
}

const activeEdge = ref<Edge | null>(null)
let session: ResizeSession | null = null

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

function restoreGlobalCursor(): void {
  document.documentElement.style.cursor = ''
  document.body.style.userSelect = ''
}

function finishResize(): void {
  const cur = session
  session = null
  activeEdge.value = null
  restoreGlobalCursor()
  window.removeEventListener('mousemove', onMouseMove)
  window.removeEventListener('mouseup', onMouseUp)
  window.removeEventListener('blur', onMouseUp)
  if (cur?.lastRect) {
    window.api.setWindowBounds(cur.lastRect, true)
  }
  window.api.setDragging(false)
}

function onMouseUp(): void {
  if (session) finishResize()
}

function onMouseMove(ev: MouseEvent): void {
  if (!session || !session.active) return
  if ((ev.buttons & 1) === 0) {
    finishResize()
    return
  }
  if (!session.ready) return

  const dx = Math.round(ev.screenX - session.sx)
  const dy = Math.round(ev.screenY - session.sy)
  const edge = session.edge

  let width = session.startW
  let height = session.startH
  let x = session.startX
  let y = session.startY

  if (edge.includes('e')) {
    width = clamp(session.startW + dx, MIN_W, session.maxW)
  } else if (edge.includes('w')) {
    width = clamp(session.startW - dx, MIN_W, session.maxW)
    x = session.rightEdge - width
  }

  if (edge.includes('s')) {
    height = clamp(session.startH + dy, MIN_H, session.maxH)
  } else if (edge.includes('n')) {
    height = clamp(session.startH - dy, MIN_H, session.maxH)
    y = session.bottomEdge - height
  }

  const prev = session.lastRect
  if (prev && prev.x === x && prev.y === y && prev.width === width && prev.height === height) {
    return
  }

  const next = { x, y, width, height }
  session.lastRect = next
  window.api.setWindowBounds(next, false)
}

function startResize(edge: Edge, ev: MouseEvent): void {
  if (ev.button !== 0) return
  if (session) finishResize()

  const availW =
    typeof window.screen?.availWidth === 'number' ? window.screen.availWidth - 24 : MAX_W
  const availH =
    typeof window.screen?.availHeight === 'number' ? window.screen.availHeight - 24 : MAX_H

  const s: ResizeSession = {
    edge,
    sx: ev.screenX,
    sy: ev.screenY,
    startX: 0,
    startY: 0,
    startW: DEFAULT_W,
    startH: DEFAULT_H,
    rightEdge: DEFAULT_W,
    bottomEdge: DEFAULT_H,
    maxW: Math.max(MIN_W, Math.min(MAX_W, availW)),
    maxH: Math.max(MIN_H, Math.min(MAX_H, availH)),
    ready: false,
    active: true,
    lastRect: null
  }
  session = s
  activeEdge.value = edge
  document.documentElement.style.cursor = CURSOR_MAP[edge]
  document.body.style.userSelect = 'none'
  window.api.setDragging(true)

  window.addEventListener('mousemove', onMouseMove)
  window.addEventListener('mouseup', onMouseUp)
  window.addEventListener('blur', onMouseUp)

  void window.api.getBounds().then((b) => {
    if (!s.active || session !== s) return
    if (!b) {
      finishResize()
      return
    }
    s.startX = b.x
    s.startY = b.y
    s.startW = b.width
    s.startH = b.height
    s.rightEdge = b.x + b.width
    s.bottomEdge = b.y + b.height
    s.ready = true
  })
}

async function resetDefaultSize(): Promise<void> {
  const b = await window.api.getBounds()
  if (!b) return
  const scr = window.screen as Screen & { availLeft?: number }
  const availLeft = typeof scr?.availLeft === 'number' ? scr.availLeft : 0
  const availW = typeof scr?.availWidth === 'number' ? scr.availWidth : 1440
  const centerX = b.x + b.width / 2
  const nextX = centerX < availLeft + availW / 2 ? b.x : b.x + b.width - DEFAULT_W
  const nextY = b.y + b.height - DEFAULT_H
  window.api.setWindowBounds(
    {
      x: Math.round(nextX),
      y: Math.round(nextY),
      width: DEFAULT_W,
      height: DEFAULT_H
    },
    true
  )
}

onUnmounted(() => {
  if (session) finishResize()
})
</script>

<template>
  <div class="pointer-events-none fixed inset-0 z-[90]">
    <!-- Top edge -->
    <div
      data-resize-edge="n"
      title="拖拽调整窗口高度（双击恢复默认尺寸）"
      class="pointer-events-auto absolute top-0 right-[10px] left-[10px] h-[4px] cursor-ns-resize transition-colors"
      :class="activeEdge === 'n' ? 'bg-primary/35' : 'hover:bg-primary/20'"
      @mousedown.stop.prevent="startResize('n', $event)"
      @dblclick.stop.prevent="resetDefaultSize"
    />
    <!-- Bottom edge -->
    <div
      data-resize-edge="s"
      title="拖拽调整窗口高度（双击恢复默认尺寸）"
      class="pointer-events-auto absolute right-[10px] bottom-0 left-[10px] h-[4px] cursor-ns-resize transition-colors"
      :class="activeEdge === 's' ? 'bg-primary/35' : 'hover:bg-primary/20'"
      @mousedown.stop.prevent="startResize('s', $event)"
      @dblclick.stop.prevent="resetDefaultSize"
    />
    <!-- Left edge -->
    <div
      data-resize-edge="w"
      title="拖拽调整窗口宽度（双击恢复默认尺寸）"
      class="pointer-events-auto absolute top-[10px] bottom-[10px] left-0 w-[4px] cursor-ew-resize transition-colors"
      :class="activeEdge === 'w' ? 'bg-primary/35' : 'hover:bg-primary/20'"
      @mousedown.stop.prevent="startResize('w', $event)"
      @dblclick.stop.prevent="resetDefaultSize"
    />
    <!-- Right edge -->
    <div
      data-resize-edge="e"
      title="拖拽调整窗口宽度（双击恢复默认尺寸）"
      class="pointer-events-auto absolute top-[10px] right-0 bottom-[10px] w-[4px] cursor-ew-resize transition-colors"
      :class="activeEdge === 'e' ? 'bg-primary/35' : 'hover:bg-primary/20'"
      @mousedown.stop.prevent="startResize('e', $event)"
      @dblclick.stop.prevent="resetDefaultSize"
    />

    <!-- Four corners -->
    <div
      data-resize-edge="nw"
      class="pointer-events-auto absolute top-0 left-0 h-[10px] w-[10px] cursor-nwse-resize"
      @mousedown.stop.prevent="startResize('nw', $event)"
      @dblclick.stop.prevent="resetDefaultSize"
    />
    <div
      data-resize-edge="ne"
      class="pointer-events-auto absolute top-0 right-0 h-[10px] w-[10px] cursor-nesw-resize"
      @mousedown.stop.prevent="startResize('ne', $event)"
      @dblclick.stop.prevent="resetDefaultSize"
    />
    <div
      data-resize-edge="sw"
      class="pointer-events-auto absolute bottom-0 left-0 h-[10px] w-[10px] cursor-nesw-resize"
      @mousedown.stop.prevent="startResize('sw', $event)"
      @dblclick.stop.prevent="resetDefaultSize"
    />
    <div
      data-resize-edge="se"
      class="pointer-events-auto absolute right-0 bottom-0 h-[10px] w-[10px] cursor-nwse-resize"
      @mousedown.stop.prevent="startResize('se', $event)"
      @dblclick.stop.prevent="resetDefaultSize"
    />
  </div>
</template>
