<script setup lang="ts">
/**
 * Nhập điểm một vòng — màn hình được dùng nhiều nhất của app.
 *
 * Ba quyết định về trải nghiệm:
 * - Mỗi người một dòng cao, ô điểm nằm bên phải trong tầm ngón tay cái. Không
 *   có nút `±`: bàn phím số không có dấu trừ, nên điểm âm nhập bằng nút `−`
 *   bên dưới (bấm từ ô trống ra thẳng số âm).
 * - Tổng và số còn thiếu hiện liên tục ở thanh dính đáy, không phải chờ bấm lưu
 *   mới biết sai.
 * - Nút "Dồn phần còn lại" làm thay phép cộng nhẩm mấy số âm — chỗ dễ sai nhất.
 *
 * Cùng một màn hình dùng cho cả nhập vòng mới và sửa vòng cũ: luật kiểm tra phải
 * giống nhau ở hai trường hợp, và cách chắc chắn nhất để chúng giống nhau là chỉ
 * có một màn hình.
 */

import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import AppHeader from '../components/AppHeader.vue';
import ConfirmAction from '../components/ConfirmAction.vue';
import NumberField from '../components/NumberField.vue';
import StepButtons from '../components/StepButtons.vue';
import ZeroSumBar from '../components/ZeroSumBar.vue';
import { DEFAULT_POINT_STEP, draftFromRound, emptyDraftFor, upsertRound } from '../domain/gameOps';
import {
  applyFlagHolder,
  applyStep,
  balanceOnto,
  computeStandings,
  flagHolderOf,
  participantsOf,
  remainingToZero,
  roundSum,
  validateRound,
} from '../domain/scoring';
import { formatPoints } from '../domain/money';
import type { Game, RoundDraft } from '../domain/types';
import { clearDraft, loadDraft, saveDraft } from '../infra/draftRepo';
import { useActiveGameStore } from '../stores/activeGameStore';

const route = useRoute();
const router = useRouter();
const active = useActiveGameStore();

const gameId = computed(() => (typeof route.params.id === 'string' ? route.params.id : ''));
/** Có mã vòng trên đường dẫn nghĩa là đang sửa vòng cũ (Task 7). */
const editingRoundId = computed(() =>
  typeof route.params.roundId === 'string' ? route.params.roundId : null,
);

const draft = ref<RoundDraft | null>(null);
/** Vòng không mở được (mã vòng sai, hoặc ván đã bị xoá). */
const openError = ref<string | null>(null);
/** Vừa khôi phục điểm nhập dở từ lần trước. */
const restoredDraft = ref(false);

/** Khoá nháp: phân biệt vòng mới với từng vòng cũ đang sửa. */
const roundKey = computed(() => editingRoundId.value ?? 'new');

/** Dựng vòng đang nhập từ ván vừa nạp. */
function prepareDraft(game: Game) {
  // Chặn cả ở đây, không chỉ ẩn nút trên bảng điểm: đường dẫn này mở trực tiếp
  // được (lịch sử trình duyệt, màn hình chính điện thoại), nên ẩn nút không phải
  // là chặn.
  if (game.status === 'finished') {
    openError.value = 'Ván này đã kết thúc. Hãy mở lại ván nếu muốn nhập hoặc sửa điểm.';
    draft.value = null;
    return;
  }

  if (editingRoundId.value !== null) {
    const round = game.rounds.find((r) => r.id === editingRoundId.value);
    if (!round) {
      openError.value = 'Không tìm thấy vòng này. Có thể nó đã bị xoá.';
      draft.value = null;
      return;
    }
    draft.value = draftFromRound(game, round);
  } else {
    draft.value = emptyDraftFor(game, game.rounds.length);
  }
  openError.value = null;
}

async function load() {
  const game = active.game?.id === gameId.value ? active.game : await active.open(gameId.value);
  if (!game) return;

  prepareDraft(game);
  if (!draft.value) return;

  // Khôi phục điểm nhập dở, nếu có và nếu còn ứng với đúng vòng này.
  const stored = await loadDraft(game.id, roundKey.value, draft.value.index);
  if (stored && Object.values(stored.entries).some((value) => value !== null)) {
    draft.value = stored;
    restoredDraft.value = true;
  }

  startAutoSave();
}

void load();
watch(() => [gameId.value, editingRoundId.value], load);

/**
 * Ghi nháp ngay sau mỗi lần sửa.
 *
 * Trước đây có hoãn 400ms để gom các chữ số, nhưng khi trình duyệt bị tắt
 * cưỡng bức hoặc máy treo thì `pagehide` không chạy, và lần sửa cuối nằm trong
 * khoảng chờ đó bị mất. Watcher của Vue đã gom mọi thay đổi trong cùng một nhịp
 * thành một lần gọi, và nháp chỉ là một bản ghi nhỏ, nên ghi ngay là rẻ.
 * IndexedDB thực hiện các lần ghi vào cùng bảng theo đúng thứ tự gọi, nên lần
 * ghi sau luôn thắng.
 *
 * Lần ghi đang chờ (nếu có) vẫn phải được ghi nốt khi rời màn hình hay khi
 * trang bị ẩn, chứ không được huỷ.
 */
let autoSaveTimer: ReturnType<typeof setTimeout> | undefined;
let stopAutoSave: (() => void) | undefined;
/** Có thay đổi chưa kịp ghi xuống đĩa. */
let hasUnsavedChanges = false;

function flushDraft(): void {
  clearTimeout(autoSaveTimer);
  if (!hasUnsavedChanges || !draft.value) return;

  hasUnsavedChanges = false;
  // Không `await`: hàm này được gọi cả lúc component đang bị tháo và lúc trang
  // bị ẩn, hai thời điểm không chờ được. `saveDraft` sao chép dữ liệu ngay khi
  // được gọi nên phần ghi còn lại không phụ thuộc vào state sống.
  void saveDraft(gameId.value, roundKey.value, draft.value);
}

function startAutoSave() {
  stopAutoSave?.();
  stopAutoSave = watch(
    draft,
    () => {
      hasUnsavedChanges = true;
      flushDraft();
    },
    { deep: true },
  );
}

/**
 * `pagehide` thay cho `beforeunload`: trên iOS Safari, `beforeunload` thường
 * không chạy khi người dùng chuyển app, còn `pagehide` thì có.
 */
function onPageHide() {
  flushDraft();
}

onMounted(() => window.addEventListener('pagehide', onPageHide));

onBeforeUnmount(() => {
  window.removeEventListener('pagehide', onPageHide);
  flushDraft();
  stopAutoSave?.();
});

/** Bỏ nháp đang chờ ghi, dùng khi nháp không còn ý nghĩa gì nữa. */
function cancelPendingDraft(): void {
  clearTimeout(autoSaveTimer);
  hasUnsavedChanges = false;
}

/** Bỏ nháp và trả các ô về trống. */
async function discardDraft() {
  const game = active.game;
  if (!game) return;

  cancelPendingDraft();
  await clearDraft(game.id, roundKey.value);
  restoredDraft.value = false;
  prepareDraft(game);
  startAutoSave();
}

const participants = computed(() =>
  active.game && draft.value ? participantsOf(active.game, draft.value.index) : [],
);

/** Tổng điểm hiện có trước vòng này, hiện mờ dưới tên để có ngữ cảnh. */
const totalsBefore = computed(() => {
  const game = active.game;
  if (!game) return new Map<string, number>();
  return new Map(computeStandings(game).map((s) => [s.playerId, s.total]));
});

/** Người cầm cờ của vòng này: điểm tự tính, không nhập tay được. */
const flagHolderId = computed(() =>
  active.game && draft.value ? flagHolderOf(active.game, draft.value.index) : null,
);

/**
 * Vòng đang nhập kèm điểm của người cầm cờ.
 *
 * Điểm này luôn được suy ra từ các ô còn lại chứ không lưu vào `draft`: nhờ vậy
 * nó không thể lệch, kể cả khi nháp khôi phục từ lần trước có số cũ hay khi đổi
 * người cầm cờ giữa chừng. Tổng, kiểm tra hợp lệ và lưu đều dùng bản này.
 */
const effectiveDraft = computed<RoundDraft | null>(() =>
  draft.value
    ? { ...draft.value, entries: applyFlagHolder(draft.value.entries, flagHolderId.value) }
    : null,
);

const sum = computed(() => (effectiveDraft.value ? roundSum(effectiveDraft.value.entries) : 0));
const remaining = computed(() =>
  effectiveDraft.value ? remainingToZero(effectiveDraft.value.entries) : 0,
);

const issues = computed(() =>
  active.game && effectiveDraft.value ? validateRound(active.game, effectiveDraft.value) : [],
);

function issueForPlayer(playerId: string): string | null {
  return issues.value.find((i) => i.playerId === playerId)?.message ?? null;
}

/**
 * Lý do chưa lưu được, hiện ngay trên nút lưu.
 *
 * Chỉ lấy lỗi đầu tiên: thanh đáy cao có hạn, và sửa lỗi đầu thường làm các lỗi
 * sau biến mất theo.
 *
 * Bỏ qua riêng lỗi tổng khác 0: thanh đáy đã hiện "Còn thiếu +20" ngay bên trên,
 * nên thêm một câu nói lại cùng con số chỉ làm thanh dày lên và đẩy nút lưu ra
 * khỏi tầm ngón tay.
 */
const blockedReason = computed(() => {
  const first = issues.value[0];
  if (!first || first.code === 'NOT_ZERO_SUM') return null;
  return first.message;
});
const canSave = computed(() => issues.value.length === 0);

/**
 * Người sẽ nhận phần còn lại.
 *
 * Ưu tiên người cuối cùng còn **chưa** nhập điểm — đó gần như luôn là người thua
 * trong cách ghi điểm thông thường: ghi điểm những người thắng trước, phần còn
 * lại là của người cuối.
 */
const absorber = computed(() => {
  if (!draft.value) return null;
  const list = participants.value;
  const blanks = list.filter((p) => draft.value!.entries[p.id] == null);
  return blanks.at(-1) ?? list.at(-1) ?? null;
});

const canBalance = computed(() => remaining.value !== 0 && absorber.value !== null);

/**
 * Đọc/ghi một ô điểm.
 *
 * Đi qua hai hàm này thay vì `v-model` trực tiếp vào `draft.entries[id]` để chỗ
 * chuyển "khoá chưa tồn tại" (`undefined`) thành "ô trống" (`null`) nằm rõ ràng
 * ở một nơi, thay vì nới lỏng kiểu của ô nhập.
 */
function entryOf(playerId: string): number | null {
  return effectiveDraft.value?.entries[playerId] ?? null;
}

function setEntry(playerId: string, value: number | null) {
  // Người cầm cờ không nhận điểm nhập tay, dù ô đã bị khoá trên giao diện.
  if (playerId === flagHolderId.value) return;
  if (draft.value) draft.value.entries[playerId] = value;
}

/** Bước tăng/giảm của ván; ván lưu trước khi có tuỳ chọn này thì dùng mặc định. */
const pointStep = computed(() => active.game?.pointStep ?? DEFAULT_POINT_STEP);

/** Tăng/giảm một ô điểm bằng nút, không cần mở bàn phím. */
function stepEntry(playerId: string, delta: number) {
  setEntry(playerId, applyStep(entryOf(playerId), delta));
}

/**
 * Tăng/giảm một bước cho tất cả mọi người, trừ người cầm cờ.
 *
 * Người cầm cờ không được động tới: điểm của họ tự tính từ các ô còn lại, nên
 * sau khi mọi người đổi thì điểm của họ đổi ngược lại cho tổng vòng vẫn về 0.
 * Ván không có người cầm cờ thì áp dụng cho tất cả.
 */
function stepAll(delta: number) {
  for (const player of participants.value) {
    if (player.id === flagHolderId.value) continue;
    stepEntry(player.id, delta);
  }
}

function balance() {
  if (!draft.value || !absorber.value) return;
  draft.value = { ...draft.value, entries: balanceOnto(draft.value.entries, absorber.value.id) };
}

const isSaving = ref(false);

async function save() {
  const game = active.game;
  if (!game || !draft.value || !canSave.value) return;

  isSaving.value = true;
  const saved = await active.apply(upsertRound(game, effectiveDraft.value ?? draft.value));
  isSaving.value = false;

  if (saved) {
    // Nháp hết việc ngay khi vòng đã nằm trong ván; để lại sẽ làm lần mở sau
    // hiện lại điểm vừa lưu như thể chưa lưu.
    cancelPendingDraft();
    await clearDraft(game.id, roundKey.value);
    await router.replace({ name: 'game', params: { id: game.id } });
  }
}

/** Xoá vòng đang mở rồi quay về bảng điểm, nơi có dải hoàn tác. */
async function removeThisRound() {
  const id = editingRoundId.value;
  const game = active.game;
  if (!id || !game) return;

  const saved = await active.deleteRound(id);
  if (saved) {
    cancelPendingDraft();
    await clearDraft(game.id, roundKey.value);
    await router.replace({ name: 'game', params: { id: game.id } });
  }
}

const title = computed(() => {
  if (!draft.value) return 'Nhập điểm';
  return `Vòng ${draft.value.index + 1}${editingRoundId.value ? ' — sửa' : ''}`;
});
</script>

<template>
  <AppHeader :title="title" :back-to="`/game/${gameId}`" />

  <main class="flex flex-1 flex-col gap-3 p-4">
    <p v-if="openError" class="card text-sm text-loss-400">{{ openError }}</p>
    <p v-else-if="active.isLoading || !draft" class="text-sm text-ink-400">Đang mở…</p>

    <template v-else>
      <div v-if="restoredDraft" class="card flex items-center gap-3 border-warn-400/40 py-3">
        <p class="min-w-0 flex-1 text-sm text-ink-200">Đã khôi phục điểm bạn đang nhập dở.</p>
        <button type="button" class="btn btn-ghost shrink-0 px-3 text-sm" @click="discardDraft">
          Nhập lại
        </button>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="btn btn-minus min-h-touch gap-1.5"
          :aria-label="`Giảm ${pointStep} điểm cho tất cả`"
          @click="stepAll(-pointStep)"
        >
          <span class="font-mono tabular-nums">All-{{ pointStep }}</span>
        </button>
        <button
          type="button"
          class="btn btn-plus min-h-touch gap-1.5"
          :aria-label="`Tăng ${pointStep} điểm cho tất cả`"
          @click="stepAll(pointStep)"
        >
          <span class="font-mono tabular-nums">All+{{ pointStep }}</span>
        </button>
      </div>
      <ul class="flex flex-col gap-2">
        <li v-for="player in participants" :key="player.id" class="card flex flex-col gap-2">
          <div class="flex items-center gap-3">
            <span class="min-w-0 flex-1">
              <span class="block truncate font-semibold text-ink-200">
                <span v-if="player.id === flagHolderId" aria-hidden="true">🚩 </span>{{ player.name }}
              </span>
              <span v-if="player.id === flagHolderId" class="block text-xs text-warn-400">
                Cầm cờ: tự nhận phần còn lại
              </span>
              <span class="block text-xs text-ink-400">
                đang có
                <span class="font-mono tabular-nums">
                  {{ formatPoints(totalsBefore.get(player.id) ?? 0) }}
                </span>
              </span>
            </span>

            <NumberField
              :model-value="entryOf(player.id)"
              @update:model-value="(value) => setEntry(player.id, value)"
              clearable
              :disabled="player.id === flagHolderId"
              class="w-44 shrink-0"
              placeholder="—"
              :invalid="!!issueForPlayer(player.id)"
              :aria-label="`Điểm của ${player.name}`"
            />
          </div>

          <StepButtons
            :step="pointStep"
            :player-name="player.name"
            :disabled="player.id === flagHolderId"
            @step="(delta) => stepEntry(player.id, delta)"
          />

          <p v-if="issueForPlayer(player.id)" class="text-sm text-loss-400">
            {{ issueForPlayer(player.id) }}
          </p>
        </li>
      </ul>

      <label class="card mt-1 flex flex-col gap-2">
        <span class="text-sm text-ink-400">Ghi chú (không bắt buộc)</span>
        <input
          v-model="draft.note"
          type="text"
          class="field"
          maxlength="80"
          placeholder="Ví dụ: tới trắng"
          autocomplete="off"
        />
      </label>

      <p v-if="active.error" class="text-sm text-loss-400">{{ active.error }}</p>

      <!-- Xoá vòng chỉ có nghĩa khi đang mở một vòng đã lưu. -->
      <ConfirmAction
        v-if="editingRoundId"
        class="mt-2"
        label="Xoá vòng này"
        :question="`Xoá vòng ${draft.index + 1}? Điểm của vòng này sẽ bị trừ khỏi tổng, và các vòng sau được đánh lại số.`"
        confirm-label="Xoá vòng"
        @confirm="removeThisRound"
      />
    </template>
  </main>

  <ZeroSumBar
    v-if="draft && !openError"
    :sum="sum"
    :remaining="remaining"
    :zero-sum="active.game?.zeroSum ?? false"
    :blocked-reason="blockedReason"
  >
    <template #helper>
      <button
        v-if="canBalance"
        type="button"
        class="btn btn-ghost mt-2 w-full text-sm"
        @click="balance"
      >
        Dồn {{ formatPoints(remaining) }} cho {{ absorber?.name }}
      </button>
    </template>

    <template #action>
      <button
        type="button"
        class="btn btn-primary w-full"
        :disabled="!canSave || isSaving"
        @click="save"
      >
        {{ isSaving ? 'Đang lưu…' : 'Lưu vòng' }}
      </button>
    </template>
  </ZeroSumBar>
</template>
