<script setup lang="ts">
/**
 * Tài khoản và dữ liệu.
 *
 * Gộp hai thứ vào một màn hình vì chúng là một câu chuyện: dữ liệu nằm trên máy
 * này, được chia theo tài khoản, và cách duy nhất để mang nó sang máy khác là
 * xuất ra file.
 */

import { ref } from 'vue';
import AppHeader from '../components/AppHeader.vue';
import GoogleSignInButton from '../components/GoogleSignInButton.vue';
import ConfirmAction from '../components/ConfirmAction.vue';
import { useAuthStore } from '../stores/authStore';
import { useGamesStore } from '../stores/gamesStore';
import type { GoogleIdentity } from '../infra/googleAuth';
import { exportAllGames, importBackup, type ImportMode } from '../infra/backup';
import { downloadTextFile } from '../infra/share';
import { GameDataError } from '../domain/schema';

const auth = useAuthStore();
const games = useGamesStore();

const isWorking = ref(false);

async function onIdentity(identity: GoogleIdentity) {
  isWorking.value = true;
  await auth.beginSignIn(identity);
  isWorking.value = false;
}

async function decideMerge(transfer: boolean) {
  isWorking.value = true;
  await auth.finishSignIn(transfer);
  isWorking.value = false;
}

function signOut() {
  auth.signOut();
}

// --- Xuất dữ liệu ---

const isExporting = ref(false);
const exportNotice = ref<string | null>(null);
const exportWarning = ref<string | null>(null);

async function exportData() {
  isExporting.value = true;
  exportNotice.value = null;
  exportWarning.value = null;

  try {
    const result = await exportAllGames();
    downloadTextFile(result.filename, result.text);
    exportNotice.value = `Đã xuất ${result.gameCount} ván vào file ${result.filename}.`;
    if (result.broken > 0) {
      // Nói ra ngay, chứ không để người dùng phát hiện lúc đã đổi điện thoại.
      exportWarning.value = `${result.broken} ván bị lỗi dữ liệu nên không nằm trong file này.`;
    }
  } catch (error) {
    exportWarning.value =
      error instanceof Error ? error.message : 'Không xuất được dữ liệu.';
  } finally {
    isExporting.value = false;
  }
}

// --- Nhập dữ liệu ---

const fileInput = ref<HTMLInputElement | null>(null);
const importMode = ref<ImportMode>('keep-both');
const isImporting = ref(false);
const importNotice = ref<string | null>(null);
const importError = ref<string | null>(null);

function pickFile() {
  importNotice.value = null;
  importError.value = null;
  fileInput.value?.click();
}

async function onFilePicked(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;

  isImporting.value = true;
  importNotice.value = null;
  importError.value = null;

  try {
    const text = await file.text();
    const result = await importBackup(text, {
      mode: importMode.value,
      ownerKey: auth.ownerKey,
    });

    const parts: string[] = [];
    if (result.added > 0) parts.push(`${result.added} ván mới`);
    if (result.overwritten > 0) parts.push(`${result.overwritten} ván được thay`);
    if (result.duplicated > 0) parts.push(`${result.duplicated} ván thêm thành bản mới`);

    importNotice.value =
      parts.length > 0 ? `Đã nhập: ${parts.join(', ')}.` : 'File không có ván nào để nhập.';

    await games.load();
  } catch (error) {
    importError.value =
      error instanceof GameDataError
        ? error.message
        : error instanceof Error
          ? `Không đọc được file: ${error.message}`
          : 'Không đọc được file.';
  } finally {
    isImporting.value = false;
    // Xoá lựa chọn để chọn lại đúng file đó lần nữa vẫn kích hoạt sự kiện.
    input.value = '';
  }
}
</script>

<template>
  <AppHeader title="Tài khoản & dữ liệu" back-to="/" />

  <main class="flex flex-1 flex-col gap-4 p-4">
    <!-- Câu hỏi gộp dữ liệu: chỉ xuất hiện khi vừa đăng nhập từ chế độ khách và
         có ván cũ. Phải hỏi, vì đó là bản dữ liệu duy nhất trên máy. -->
    <section v-if="auth.pendingIdentity" class="card flex flex-col gap-3 border-warn-400/40">
      <h2 class="font-bold text-ink-200">Chuyển dữ liệu sang tài khoản này?</h2>
      <p class="text-sm text-ink-400">
        Bạn có {{ auth.guestGameCount }} ván được lưu ở chế độ khách. Chuyển sang
        <span class="text-ink-200">{{ auth.pendingIdentity.email }}</span>
        thì chúng sẽ xuất hiện khi bạn đăng nhập tài khoản này. Để riêng thì chúng vẫn còn, nhưng
        chỉ thấy lại khi quay về chế độ khách.
      </p>
      <div class="flex flex-col gap-2">
        <button
          type="button"
          class="btn btn-primary"
          :disabled="isWorking"
          @click="decideMerge(true)"
        >
          Chuyển {{ auth.guestGameCount }} ván sang tài khoản
        </button>
        <button type="button" class="btn btn-ghost" :disabled="isWorking" @click="decideMerge(false)">
          Để riêng ở chế độ khách
        </button>
      </div>
    </section>

    <section class="card flex flex-col gap-3">
      <h2 class="font-bold text-ink-200">Đang dùng</h2>

      <div class="flex items-center gap-3">
        <img
          v-if="auth.picture"
          :src="auth.picture"
          alt=""
          class="size-11 shrink-0 rounded-full"
          referrerpolicy="no-referrer"
        />
        <span
          v-else
          class="flex size-11 shrink-0 items-center justify-center rounded-full bg-ink-700 text-lg font-bold text-ink-200"
          aria-hidden="true"
        >
          {{ auth.label.slice(0, 1).toUpperCase() }}
        </span>

        <span class="min-w-0 flex-1">
          <span class="block truncate font-semibold text-ink-200">{{ auth.label }}</span>
          <span class="block truncate text-sm text-ink-400">
            {{ auth.isGuest ? 'Không đăng nhập' : auth.ownerKey }}
          </span>
        </span>
      </div>

      <p class="text-sm text-ink-400">
        {{ games.games.length }} ván trong vùng dữ liệu này.
      </p>

      <template v-if="auth.isGuest">
        <GoogleSignInButton v-if="!auth.pendingIdentity" @identity="onIdentity" />
      </template>
      <ConfirmAction
        v-else
        label="Đăng xuất"
        question="Đăng xuất chỉ đổi vùng dữ liệu đang xem về chế độ khách. Không ván nào bị xoá — đăng nhập lại là thấy lại đầy đủ."
        confirm-label="Đăng xuất"
        @confirm="signOut"
      />
    </section>

    <section class="card flex flex-col gap-2">
      <h2 class="font-bold text-ink-200">Dữ liệu nằm ở đâu</h2>
      <p class="text-sm leading-relaxed text-ink-400">
        Toàn bộ ván chơi được lưu trong bộ nhớ của trình duyệt trên chính thiết bị này, không gửi
        lên server nào. Vì vậy app chạy được khi không có mạng — nhưng cũng vì vậy, xoá dữ liệu
        trình duyệt hoặc đổi điện thoại sẽ mất hết. Hãy xuất dữ liệu ra file để giữ bản sao.
      </p>
      <p class="text-sm text-ink-400">
        Đăng nhập không bảo vệ dữ liệu, chỉ chia dữ liệu theo tài khoản khi nhiều người dùng chung
        một máy.
      </p>
    </section>

    <section class="card flex flex-col gap-3">
      <h2 class="font-bold text-ink-200">Xuất dữ liệu</h2>
      <p class="text-sm text-ink-400">
        Lưu toàn bộ ván (của mọi tài khoản trên máy này) thành một file JSON. Đây là cách duy nhất
        để mang dữ liệu sang điện thoại khác.
      </p>
      <button type="button" class="btn btn-primary" :disabled="isExporting" @click="exportData">
        {{ isExporting ? 'Đang xuất…' : 'Xuất ra file' }}
      </button>
      <p v-if="exportNotice" class="text-sm text-gain-400">{{ exportNotice }}</p>
      <p v-if="exportWarning" class="text-sm text-warn-400">{{ exportWarning }}</p>
    </section>

    <section class="card flex flex-col gap-3">
      <h2 class="font-bold text-ink-200">Nhập dữ liệu</h2>
      <p class="text-sm text-ink-400">
        Chọn file đã xuất trước đó. Không ván nào đang có bị xoá. Ván được nhập vào vùng dữ liệu
        đang dùng ({{ auth.isGuest ? 'chế độ khách' : auth.ownerKey }}).
      </p>

      <fieldset class="flex flex-col gap-2">
        <legend class="mb-1 text-sm text-ink-400">Nếu một ván trong file đã có trên máy:</legend>
        <label class="flex min-h-touch items-center gap-3">
          <input v-model="importMode" type="radio" value="keep-both" class="size-5" />
          <span class="text-sm">Giữ cả hai bản (an toàn hơn)</span>
        </label>
        <label class="flex min-h-touch items-center gap-3">
          <input v-model="importMode" type="radio" value="overwrite" class="size-5" />
          <span class="text-sm">Lấy bản trong file, thay bản đang có</span>
        </label>
      </fieldset>

      <input
        ref="fileInput"
        type="file"
        accept="application/json,.json"
        class="hidden"
        aria-label="Chọn file dữ liệu để nhập"
        @change="onFilePicked"
      />
      <button type="button" class="btn btn-ghost" :disabled="isImporting" @click="pickFile">
        {{ isImporting ? 'Đang nhập…' : 'Chọn file để nhập' }}
      </button>

      <p v-if="importNotice" class="text-sm text-gain-400">{{ importNotice }}</p>
      <p v-if="importError" class="text-sm text-loss-400">{{ importError }}</p>
    </section>
  </main>
</template>
