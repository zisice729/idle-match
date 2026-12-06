<script setup>
import { ref, onMounted } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';

const route = useRoute();
const router = useRouter();
const demand = ref(null);
const match = ref(null);
const loading = ref(true);
const confirming = ref(false);

async function load() {
  loading.value = true;
  try {
    demand.value = await api.post('/demands/detail', { id: route.params.id });
    match.value = await api.post('/demands/matches', { id: route.params.id });
  } finally {
    loading.value = false;
  }
}

function pct(score) {
  return Math.round(Number(score) * 100);
}

/** 确认交换：进入交接流程 */
async function confirmHandover(r) {
  await ElMessageBox.confirm(
    `确定要交换「${r.item.title}」吗？将向卖家发起交接请求，对方同意后完成交换。`,
    '确认交换',
    { type: 'primary', confirmButtonText: '发起交换', cancelButtonText: '再想想' }
  );
  confirming.value = true;
  try {
    const data = await api.post('/handovers/confirm', { demandId: route.params.id, itemId: r.item.id });
    ElMessage.success('已发起，等待卖家确认（48 小时内有效）');
    load();
  } catch (e) {
    /* 拦截器已提示 */
  } finally {
    confirming.value = false;
  }
}

/** 反馈不相关：帮助改进匹配 */
async function feedback(r) {
  await api.post('/demands/feedback', { id: route.params.id, itemId: r.item.id, reason: '不相关' });
  ElMessage.success('已记录反馈，感谢帮助改进匹配');
}

/** 重新匹配（限流 1 次/分钟） */
async function rematch() {
  try {
    await api.post('/demands/rematch', { id: route.params.id });
    ElMessage.success('重新匹配完成');
    load();
  } catch (e) {
    /* 拦截器已提示 */
  }
}

onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <el-page-header content="匹配结果" style="margin-bottom: 14px" @back="router.push('/demands')" />
    <el-alert v-if="demand && demand.status === 'completed'" type="success" :closable="false"
      title="该需求已完成交换" style="margin-bottom: 14px" />

    <el-card v-if="match" shadow="never" class="meta-card">
      <div class="meta-row">
        <span class="q">“{{ demand?.content }}”</span>
        <el-button size="small" :disabled="demand && demand.status !== 'matching'" @click="rematch">重新匹配</el-button>
      </div>
      <div class="meta-info">
        召回 {{ match.recallCount }} 件候选（{{ { hybrid: '关键词+向量双路', keyword_only: '关键词', fallback: '兜底' }[match.recallSource] || match.recallSource }}）
        ｜ 语义精排{{ match.rankDegraded ? '降级 ⚠️' : '正常' }}
        ｜ 耗时 {{ match.rankCostMs }}ms
        <el-tag v-if="match.clicked && match.clicked.confirmed" size="small" type="success" effect="plain">已确认交换</el-tag>
      </div>
    </el-card>

    <el-empty v-if="match && match.results.length === 0" description="没有找到合适的物品，试试换个说法再重新匹配" />

    <div v-for="(r, i) in match?.results || []" :key="r.item.id" class="match-item">
      <el-card shadow="hover">
        <div class="row">
          <div class="rank" :class="{ top: i === 0 }">{{ i + 1 }}</div>
          <el-image v-if="r.item.images && r.item.images.length" :src="r.item.images[0]" fit="cover" class="cover" @click="router.push(`/items/${r.item.id}`)" />
          <div v-else class="cover cover-empty" @click="router.push(`/items/${r.item.id}`)">📦</div>
          <div class="body">
            <div class="title-row">
              <span class="t" @click="router.push(`/items/${r.item.id}`)">{{ r.item.title }}</span>
              <el-tag v-if="r.item.category" size="small" effect="plain">{{ r.item.category }}</el-tag>
              <el-tag v-if="r.item.conditionLevel" size="small" type="success" effect="plain">{{ r.item.conditionLevel }}</el-tag>
              <el-tag v-if="r.item.status === 'handover_pending'" size="small" type="warning">交接中</el-tag>
            </div>
            <p class="reason">💡 {{ r.reason }}</p>
            <div class="ops">
              <el-button type="primary" size="small" :loading="confirming"
                :disabled="demand.status !== 'matching' || r.item.status !== 'on_sale'"
                @click="confirmHandover(r)">交换</el-button>
              <el-button size="small" @click="feedback(r)">不相关</el-button>
              <span class="seller">卖家：{{ r.item.owner?.nickname }}</span>
            </div>
          </div>
          <div class="score-ring">
            <el-progress type="dashboard" :percentage="pct(r.score)" :width="64"
              :color="[{ color: '#f56c6c', percentage: 40 }, { color: '#e6a23c', percentage: 70 }, { color: '#67c23a', percentage: 100 }]" />
            <div class="score-label">匹配度</div>
          </div>
        </div>
      </el-card>
    </div>
  </div>
</template>

<style scoped>
.meta-card { margin-bottom: 14px; }
.meta-row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.q { font-size: 15px; font-weight: 600; }
.meta-info { color: #999; font-size: 12px; margin-top: 8px; display: flex; align-items: center; gap: 8px; }
.match-item { margin-bottom: 12px; }
.row { display: flex; gap: 14px; align-items: flex-start; }
.rank { width: 28px; height: 28px; border-radius: 50%; background: #e4e7ed; color: #666; display: flex; align-items: center; justify-content: center; font-weight: 700; flex-shrink: 0; }
.rank.top { background: #f56c6c; color: #fff; }
.cover { width: 96px; height: 96px; border-radius: 8px; flex-shrink: 0; cursor: pointer; }
.cover-empty { display: flex; align-items: center; justify-content: center; font-size: 30px; background: #f0f2f5; color: #b0b6bf; }
.body { flex: 1; min-width: 0; }
.title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.t { font-weight: 700; font-size: 15px; cursor: pointer; }
.t:hover { color: #409eff; }
.reason { color: #606266; font-size: 13px; background: #f8f9fb; padding: 8px 10px; border-radius: 6px; line-height: 1.7; margin: 8px 0; }
.ops { display: flex; align-items: center; gap: 8px; }
.seller { font-size: 12px; color: #aaa; margin-left: auto; }
.score-ring { flex-shrink: 0; text-align: center; }
.score-label { font-size: 11px; color: #999; margin-top: 4px; }
</style>
