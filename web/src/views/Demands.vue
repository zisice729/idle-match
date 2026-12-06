<script setup>
import { ref, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import api from '../api';

const router = useRouter();
const list = ref([]);
const loading = ref(false);
const creating = ref(false);
const content = ref('');
const dialog = ref(false);

const STATUS_MAP = {
  matching: ['匹配中', 'primary'],
  awaiting_confirm: ['等待对方确认', 'warning'],
  completed: ['已成交', 'success'],
  cancelled: ['已取消', 'info'],
};

async function load() {
  loading.value = true;
  try {
    const data = await api.post('/demands/mine', { page: 1, pageSize: 100 });
    list.value = data.list;
  } finally {
    loading.value = false;
  }
}

/** 发布需求：同步执行匹配（LLM 精排约需数秒） */
async function createDemand() {
  if (content.value.trim().length < 5) return ElMessage.warning('需求描述至少 5 个字');
  creating.value = true;
  try {
    const data = await api.post('/demands/create', { content: content.value });
    dialog.value = false;
    content.value = '';
    ElMessage.success('发布成功，正在为你匹配…');
    router.push(`/demands/${data.id}`);
  } catch (e) {
    /* 拦截器已提示 */
  } finally {
    creating.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div v-loading="loading">
    <div class="head">
      <h2>我的需求</h2>
      <el-button type="primary" @click="dialog = true">发布需求（AI 匹配）</el-button>
    </div>
    <el-alert type="info" :closable="false" style="margin-bottom: 14px"
      title="写清楚想要什么、成色要求、用途场景，AI 会从全校在售闲置中为你找出最合适的 5 件并说明推荐理由。" />
    <el-empty v-if="!loading && list.length === 0" description="还没有发布过需求" />
    <el-table v-else :data="list" stripe>
      <el-table-column prop="content" label="需求描述" min-width="320" show-overflow-tooltip />
      <el-table-column label="状态" width="130">
        <template #default="{ row }">
          <el-tag :type="(STATUS_MAP[row.status] || ['未知', 'info'])[1]">{{ (STATUS_MAP[row.status] || [row.status])[0] }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="140">
        <template #default="{ row }">
          <el-button type="primary" size="small" @click="router.push(`/demands/${row.id}`)">查看匹配</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="dialog" title="发布需求" width="520">
      <el-input v-model="content" type="textarea" :rows="4" maxlength="2000" show-word-limit
        placeholder="例：想找考研用的高数教材，九成新以上，笔记少一点的" />
      <template #footer>
        <el-button @click="dialog = false">取消</el-button>
        <el-button type="primary" :loading="creating" @click="createDemand">发布并匹配</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.head { display: flex; justify-content: space-between; align-items: center; }
</style>
