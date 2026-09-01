<script setup lang="ts">
import type { Board, Position } from '../types/game.js';

const props = defineProps<{
  board: Board;
  selected: Position | null;
  disabled?: boolean;
  highlighted?: Position[];
}>();

const emit = defineEmits<{
  select: [position: Position];
}>();

function isSelected(row: number, column: number): boolean {
  return props.selected?.row === row && props.selected.column === column;
}

function isHighlighted(row: number, column: number): boolean {
  return props.highlighted?.some((position) => position.row === row && position.column === column) ?? false;
}
</script>

<template>
  <div class="game-board" :style="{ '--board-size': board.size }">
    <button
      v-for="(cell, index) in board.cells.flat()"
      :key="index"
      :data-position="`${Math.floor(index / board.size)}-${index % board.size}`"
      class="tile"
      :class="{
        selected: isSelected(Math.floor(index / board.size), index % board.size),
        'move-highlight': isHighlighted(Math.floor(index / board.size), index % board.size),
      }"
      :disabled="cell === null || props.disabled"
      type="button"
      @click="emit('select', { row: Math.floor(index / board.size), column: index % board.size })"
    >
      {{ cell ?? '' }}
    </button>
  </div>
</template>
