<script setup>
import { ref, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';

const list = ref([]);
const loading = ref(false);

async function load() {
  loading.value = true;
  try {
    const data = await api.post('/handovers/outgoing', {});
    list.value = data.list;
  } finally {
    loading.value = false;
  }
}

async function cancel(r) {
  await ElMessageBox.confirm('取消后物品将恢复在售，确定取消？', '取消请求', { type: 'warning' });
  await api.post('/handovers/decide', { id: r.id, action: 'cancel' });
  ElMessage.success('已取消');
  load();
}

onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <h2>📤 我发起的交换</h2>
    <el-empty v-if="!loading && list.length === 0" description="还没有发起过交换。去「我的需求」查看匹配结果并发起交换吧" />
    <el-card v-for="r in list" :key="r.id" shadow="hover" class="req-card">
      <div class="row">
        <div class="info">
          <div class="t">{{ r.itemTitle }}</div>
          <div class="line">
            <el-tag :type="r.status === 'pending' ? 'warning' : r.status === 'accepted' ? 'success' : 'info'" size="small">
              {{ { pending: '等待卖家确认', accepted: '已成交', rejected: '被拒绝', expired: '已过期' }[r.status] || r.status }}
            </el-tag>
            <span class="who">卖家：{{ r.owner?.nickname }}</span>
          </div>
          <div class="line need">我的需求：“{{ r.demandContent }}”</div>
        </div>
        <div v-if="r.status === 'pending'" class="ops">
          <el-button size="small" @click="cancel(r)">取消请求</el-button>
        </div>
      </div>
    </el-card>
  </div>
</template>

<style scoped>
.req-card { margin-bottom: 12px; }
.row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.t { font-weight: 700; font-size: 15px; margin-bottom: 6px; }
.line { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #666; margin-top: 4px; }
.need { color: #909399; }
.ops { flex-shrink: 0; }
</style>
