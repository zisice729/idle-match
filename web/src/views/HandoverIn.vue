<script setup>
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import api from '../api';

const list = ref([]);
const loading = ref(false);
const acting = ref(false);
const dialog = ref(false);
const current = ref(null);
const form = ref({ location: '', remark: '' });

async function load() {
  loading.value = true;
  try {
    const data = await api.post('/handovers/incoming', {});
    list.value = data.list;
  } finally {
    loading.value = false;
  }
}

function openAccept(r) {
  current.value = r;
  form.value = { location: '', remark: '' };
  dialog.value = true;
}

async function accept() {
  if (!form.value.location.trim()) return ElMessage.warning('请填写交接地点');
  acting.value = true;
  try {
    await api.post('/handovers/decide', { id: current.value.id, action: 'accept', location: form.value.location, remark: form.value.remark || undefined });
    ElMessage.success('已同意，交换完成！请在约定时间地点交接');
    dialog.value = false;
    load();
  } catch (e) {
    /* 拦截器已提示 */
  } finally {
    acting.value = false;
  }
}

async function reject(r) {
  acting.value = true;
  try {
    await api.post('/handovers/decide', { id: r.id, action: 'reject' });
    ElMessage.success('已拒绝，物品恢复在售');
    load();
  } catch (e) {
    /* 拦截器已提示 */
  } finally {
    acting.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <h2>📥 收到的交换请求</h2>
    <el-empty v-if="!loading && list.length === 0" description="暂时没有新的交换请求" />
    <el-card v-for="r in list" :key="r.id" shadow="hover" class="req-card">
      <div class="row">
        <div class="info">
          <div class="t">{{ r.itemTitle }}</div>
          <div class="line">
            <el-tag :type="r.status === 'pending' ? 'warning' : r.status === 'accepted' ? 'success' : 'info'" size="small">
              {{ { pending: '待处理', accepted: '已同意', rejected: '已拒绝', expired: '已过期' }[r.status] || r.status }}
            </el-tag>
            <span class="who">{{ r.requester?.nickname }} 想要交换这件物品</span>
          </div>
          <div class="line need">TA 的需求：“{{ r.demandContent }}”</div>
          <div v-if="r.expiresAt && r.status === 'pending'" class="line expire">
            48 小时内有效（到期自动关闭）
          </div>
        </div>
        <div v-if="r.status === 'pending'" class="ops">
          <el-button type="primary" @click="openAccept(r)">同意</el-button>
          <el-button @click="reject(r)">拒绝</el-button>
        </div>
      </div>
    </el-card>

    <el-dialog v-model="dialog" title="同意交换" width="460">
      <p style="margin-top: 0">同意后物品将标记为「已交接」，需求完成。</p>
      <el-form label-width="80px">
        <el-form-item label="交接地点" required>
          <el-input v-model="form.location" placeholder="如：东区图书馆门口" />
        </el-form-item>
        <el-form-item label="备注">
          <el-input v-model="form.remark" placeholder="如：明天下午三点（可不填）" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="acting" @click="accept">确认同意</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.req-card { margin-bottom: 12px; }
.row { display: flex; justify-content: space-between; align-items: center; gap: 12px; }
.t { font-weight: 700; font-size: 15px; margin-bottom: 6px; }
.line { display: flex; align-items: center; gap: 8px; font-size: 13px; color: #666; margin-top: 4px; }
.need { color: #909399; }
.expire { color: #e6a23c; font-size: 12px; }
.ops { flex-shrink: 0; display: flex; gap: 8px; }
</style>
