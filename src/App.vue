<script setup lang="ts">
/**
 * Khung ngoài của app.
 *
 * Chỉ lo ba việc: giới hạn bề rộng nội dung (để trên tablet/desktop không bị
 * giãn thành một dải chữ dài), chừa lề cho vùng tai thỏ, và giữ dải thông báo
 * cập nhật. Mỗi view tự dựng header của mình vì nút quay lại và hành động ở mỗi
 * màn hình mỗi khác.
 */

import UpdatePrompt from './components/UpdatePrompt.vue';
</script>

<template>
  <div class="px-safe mx-auto flex min-h-dvh w-full max-w-screen-sm flex-col">
    <UpdatePrompt />
    <RouterView />
  </div>
</template>
