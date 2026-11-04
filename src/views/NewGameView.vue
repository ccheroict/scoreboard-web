<script setup lang="ts">
/**
 * Lập ván mới, chia hai bước.
 *
 * Chia bước vì trên màn hình điện thoại, bàn phím chiếm nửa dưới: một form gộp
 * cả luật chơi và danh sách người chơi sẽ buộc người dùng cuộn qua lại giữa hai
 * nhóm thông tin không liên quan nhau.
 */

import { computed, nextTick, ref } from 'vue';
import { useRouter } from 'vue-router';
import AppHeader from '../components/AppHeader.vue';
import NumberField from '../components/NumberField.vue';
import ToggleSwitch from '../components/ToggleSwitch.vue';
import {
  DEFAULT_POINT_STEP,
  MAX_NAME_LENGTH,
  MAX_PLAYER_NAME_LENGTH,
  POINT_STEP_OPTIONS,
  validateNewGame,
} from '../domain/gameOps';
import type { NewGameIssue } from '../domain/gameOps';
import type { ScoreOrder } from '../domain/types';
import { formatMoney } from '../domain/money';
import { useGamesStore } from '../stores/gamesStore';

const router = useRouter();
const games = useGamesStore();

const step = ref<1 | 2>(1);
/** Chỉ hiện lỗi sau khi người dùng đã thử đi tiếp, để form không "mắng" từ đầu. */
const showIssues = ref(false);

const name = ref('');
/** Bật sẵn: phần lớn trò chơi bài tính điểm theo kiểu người thắng ăn của người thua. */
const zeroSum = ref(true);
/** Mặc định các trò thông thường coi điểm cao là thắng. */
const scoreOrder = ref<ScoreOrder>('high-to-low');
const pointStep = ref<number>(DEFAULT_POINT_STEP);
const convertToMoney = ref(false);
const moneyPerPoint = ref<number | null>(null);

/** Bốn dòng sẵn — số người thường gặp nhất; dòng để trống sẽ bị bỏ qua. */
const playerRows = ref<{ name: string; initialScore: number | null }[]>([
  { name: '', initialScore: 0 },
  { name: '', initialScore: 0 },
  { name: '', initialScore: 0 },
  { name: '', initialScore: 0 },
]);

const nameInputs = ref<HTMLInputElement[]>([]);

/**
 * Chỉ những dòng đã có tên được coi là người chơi.
 *
 * Nhờ vậy bốn dòng trống mặc định không biến thành bốn thông báo lỗi, và trọng
 * tài chỉ cần điền đủ số người thực tế rồi bấm bắt đầu.
 */
const filledPlayers = computed(() =>
  playerRows.value
    .map((row, index) => ({ ...row, index }))
    .filter((row) => row.name.trim().length > 0),
);

const draft = computed(() => ({
  name: name.value,
  ownerKey: '', // store tự gắn tài khoản hiện tại
  zeroSum: zeroSum.value,
  scoreOrder: scoreOrder.value,
  pointStep: pointStep.value,
  moneyPerPoint: convertToMoney.value ? moneyPerPoint.value : null,
  players: filledPlayers.value.map((row) => ({
    name: row.name,
    initialScore: row.initialScore ?? 0,
  })),
}));

const issues = computed<NewGameIssue[]>(() => validateNewGame(draft.value));

function issueFor(field: NewGameIssue['field']): string | null {
  if (!showIssues.value) return null;
  return issues.value.find((i) => i.field === field)?.message ?? null;
}

/** Lỗi của một dòng người chơi, tra theo vị trí dòng trên màn hình. */
function issueForRow(rowIndex: number): string | null {
  if (!showIssues.value) return null;
  const filled = filledPlayers.value.findIndex((row) => row.index === rowIndex);
  if (filled === -1) return null;
  return issues.value.find((i) => i.field === 'player' && i.index === filled)?.message ?? null;
}

const step1Issues = computed(() =>
  issues.value.filter((i) => i.field === 'name' || i.field === 'moneyPerPoint'),
);

function goToStep2() {
  showIssues.value = true;
  if (step1Issues.value.length > 0) return;
  showIssues.value = false;
  step.value = 2;
}

function addPlayerRow() {
  playerRows.value.push({ name: '', initialScore: 0 });
  // Đưa con trỏ vào dòng vừa thêm: thêm người chơi thì việc tiếp theo chắc chắn
  // là gõ tên họ.
  void nextTick(() => nameInputs.value[playerRows.value.length - 1]?.focus());
}

function removePlayerRow(index: number) {
  playerRows.value.splice(index, 1);
}

const isSubmitting = ref(false);

async function submit() {
  showIssues.value = true;
  if (issues.value.length > 0) return;

  isSubmitting.value = true;
  const created = await games.create({
    name: draft.value.name,
    zeroSum: draft.value.zeroSum,
    scoreOrder: draft.value.scoreOrder,
    pointStep: draft.value.pointStep,
    moneyPerPoint: draft.value.moneyPerPoint,
    players: draft.value.players,
  });
  isSubmitting.value = false;

  if (created) {
    await router.replace({ name: 'game', params: { id: created.id } });
  }
}

const moneyPresets = [1000, 2000, 5000, 10000];

/** Ví dụ cụ thể giúp hiểu mệnh giá: thua 10 điểm là mất bao nhiêu tiền. */
const moneyExample = computed(() => {
  const rate = moneyPerPoint.value;
  if (!convertToMoney.value || rate === null || rate <= 0) return null;
  return `10 điểm = ${formatMoney(rate * 10)}`;
});
</script>

<template>
  <AppHeader :title="step === 1 ? 'Ván mới' : 'Người chơi'" :back-to="step === 1 ? '/' : undefined">
    <template v-if="step === 2" #actions>
      <button type="button" class="btn btn-ghost px-3 text-sm" @click="step = 1">Quay lại</button>
    </template>
  </AppHeader>

  <main class="flex flex-1 flex-col gap-4 p-4">
    <!-- Bước 1: luật của ván -->
    <template v-if="step === 1">
      <div class="card flex flex-col gap-2">
        <label for="game-name" class="text-sm font-semibold text-ink-200">Tên ván</label>
        <input
          id="game-name"
          v-model="name"
          type="text"
          class="field"
          :class="issueFor('name') ? 'border-loss-500' : ''"
          :maxlength="MAX_NAME_LENGTH"
          placeholder="Ví dụ: Tiến lên tối thứ 6"
          autocomplete="off"
          enterkeyhint="next"
        />
        <p v-if="issueFor('name')" class="text-sm text-loss-400">{{ issueFor('name') }}</p>
      </div>

      <div class="card">
        <ToggleSwitch
          v-model="zeroSum"
          label="Bắt buộc tổng điểm mỗi vòng = 0"
          hint="Ai ăn bao nhiêu thì người khác thua đúng bấy nhiêu. Khi bật, app chặn lưu vòng nếu tổng chưa về 0."
        />
      </div>

      <fieldset class="card flex flex-col gap-2">
        <legend class="float-left mb-1 w-full font-semibold text-ink-200">
          Cách xếp hạng
        </legend>
        <p class="text-sm text-ink-400">
          Bảng tổng kết tự sắp xếp lại sau mỗi vòng. Thứ tự cột ở bảng chi tiết vẫn giữ nguyên.
        </p>

        <div class="mt-1 grid grid-cols-2 gap-2">
          <button
            type="button"
            class="btn min-h-touch"
            :class="scoreOrder === 'high-to-low' ? 'btn-primary' : 'btn-ghost'"
            :aria-pressed="scoreOrder === 'high-to-low'"
            aria-label="Điểm cao xếp trước"
            @click="scoreOrder = 'high-to-low'"
          >
            Điểm cao trước
          </button>
          <button
            type="button"
            class="btn min-h-touch"
            :class="scoreOrder === 'low-to-high' ? 'btn-primary' : 'btn-ghost'"
            :aria-pressed="scoreOrder === 'low-to-high'"
            aria-label="Điểm thấp xếp trước"
            @click="scoreOrder = 'low-to-high'"
          >
            Điểm thấp trước
          </button>
        </div>
      </fieldset>

      <fieldset class="card flex flex-col gap-2">
        <!-- `float-left w-full` để nhãn nằm trong thẻ như một tiêu đề thường.
             Mặc định trình duyệt đặt <legend> chờm lên viền của <fieldset>, nên
             nó trông lệch hẳn so với tiêu đề của các thẻ khác. -->
        <legend class="float-left mb-1 w-full font-semibold text-ink-200">
          Bước tăng/giảm điểm
        </legend>
        <p class="text-sm text-ink-400">
          Mỗi lần bấm nút <span class="font-mono">−</span> hoặc
          <span class="font-mono">+</span> ở màn hình nhập điểm thì điểm thay đổi bấy nhiêu. Vẫn gõ
          số trực tiếp được như thường.
        </p>

        <div class="mt-1 grid grid-cols-4 gap-2">
          <button
            v-for="option in POINT_STEP_OPTIONS"
            :key="option"
            type="button"
            class="btn min-h-touch font-mono"
            :class="pointStep === option ? 'btn-primary' : 'btn-ghost'"
            :aria-pressed="pointStep === option"
            :aria-label="`Bước ${option} điểm`"
            @click="pointStep = option"
          >
            {{ option }}
          </button>
        </div>
      </fieldset>

      <div class="card flex flex-col gap-3">
        <ToggleSwitch
          v-model="convertToMoney"
          label="Quy đổi điểm thành tiền"
          hint="Bảng điểm sẽ hiện thêm số tiền tương ứng."
        />

        <div v-if="convertToMoney" class="flex flex-col gap-2">
          <!-- Không dùng <label for>: NumberField bọc ô nhập trong một thẻ div,
               nên nhãn sẽ trỏ vào vỏ chứ không vào ô. Ô tự mang aria-label. -->
          <span class="text-sm text-ink-400">Số tiền cho 1 điểm</span>
          <NumberField
            v-model="moneyPerPoint"
            :allow-negative="false"
            :invalid="!!issueFor('moneyPerPoint')"
            placeholder="1000"
            aria-label="Số tiền cho một điểm"
          />
          <div class="flex flex-wrap gap-2">
            <button
              v-for="preset in moneyPresets"
              :key="preset"
              type="button"
              class="btn btn-ghost px-3 text-sm"
              @click="moneyPerPoint = preset"
            >
              {{ formatMoney(preset) }}
            </button>
          </div>
          <p v-if="moneyExample" class="text-sm text-ink-400">{{ moneyExample }}</p>
          <p v-if="issueFor('moneyPerPoint')" class="text-sm text-loss-400">
            {{ issueFor('moneyPerPoint') }}
          </p>
        </div>
      </div>

      <button type="button" class="btn btn-primary mt-auto" @click="goToStep2">
        Tiếp: thêm người chơi
      </button>
    </template>

    <!-- Bước 2: người chơi và điểm khởi đầu -->
    <template v-else>
      <p class="text-sm text-ink-400">
        Mỗi người có thể bắt đầu với số điểm riêng. Để 0 nếu tính điểm từ đầu. Dòng không điền tên
        sẽ được bỏ qua.
      </p>

      <div class="card flex flex-col gap-3">
        <div
          v-for="(row, index) in playerRows"
          :key="index"
          class="flex flex-col gap-1.5 border-b border-ink-800 pb-3 last:border-0 last:pb-0"
        >
          <div class="flex items-stretch gap-2">
            <input
              :ref="(el) => { if (el) nameInputs[index] = el as HTMLInputElement; }"
              v-model="row.name"
              type="text"
              class="field min-w-0 flex-1"
              :class="issueForRow(index) ? 'border-loss-500' : ''"
              :maxlength="MAX_PLAYER_NAME_LENGTH"
              :placeholder="`Người chơi ${index + 1}`"
              autocomplete="off"
              enterkeyhint="next"
              :aria-label="`Tên người chơi ${index + 1}`"
            />
            <button
              type="button"
              class="btn btn-ghost min-w-touch shrink-0 px-0"
              :aria-label="`Bỏ người chơi ${index + 1}`"
              :disabled="playerRows.length <= 2"
              @click="removePlayerRow(index)"
            >
              <svg class="size-4" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" />
              </svg>
            </button>
          </div>

          <div class="flex items-center gap-2">
            <span class="w-28 shrink-0 text-sm text-ink-400">Điểm khởi đầu</span>
            <NumberField
              v-model="row.initialScore"
              sign-toggle
              class="flex-1"
              :aria-label="`Điểm khởi đầu của người chơi ${index + 1}`"
            />
          </div>

          <p v-if="issueForRow(index)" class="text-sm text-loss-400">{{ issueForRow(index) }}</p>
        </div>
      </div>

      <button type="button" class="btn btn-ghost" @click="addPlayerRow">+ Thêm người chơi</button>

      <p v-if="issueFor('players')" class="text-sm text-loss-400">{{ issueFor('players') }}</p>
      <p v-if="games.error" class="text-sm text-loss-400">{{ games.error }}</p>

      <button
        type="button"
        class="btn btn-primary mt-auto"
        :disabled="isSubmitting"
        @click="submit"
      >
        {{ isSubmitting ? 'Đang tạo…' : 'Bắt đầu ván' }}
      </button>
    </template>
  </main>
</template>
