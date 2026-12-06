<template>
  <el-card>
    <template #header>
      LLM 调用日志（全量审计：tokens / 耗时 / 重试 / 降级）
      <el-select v-model="scene" clearable placeholder="全部场景" style="margin-left:16px; width:140px" @change="reload">
        <el-option label="提取 extraction" value="extraction" />
        <el-option label="精排 ranking" value="ranking" />
        <el-option label="向量 embedding" value="embedding" />
      </el-select>
      <el-pagination v-model:current-page="page" :page-size="pageSize" :total="total"
        layout="total, prev, pager, next" style="float:right" @current-change="load" />
    </template>
    <el-table :data="rows" border size="small">
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column prop="scene" label="场景" width="100" />
      <el-table-column prop="model" label="模型" width="140" />
      <el-table-column prop="promptVersion" label="提示词" width="80" />
      <el-table-column prop="inputTokens" label="输入 tk" width="90" />
      <el-table-column prop="outputTokens" label="输出 tk" width="90" />
      <el-table-column label="耗时" width="90">
        <template #default="{ row }">{{ row.costMs }} ms</template>
      </el-table-column>
      <el-table-column label="结果" width="110">
        <template #default="{ row }">
          <el-tag v-if="row.success" type="success" size="small">成功</el-tag>
          <el-tag v-else type="danger" size="small">{{ row.errorType || '失败' }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="尝试" width="70">
        <template #default="{ row }">第 {{ row.attempt }} 次</template>
      </el-table-column>
      <el-table-column prop="refId" label="关联ID" width="90" />
      <el-table-column prop="createdAt" label="时间" width="160" />
    </el-table>
  </el-card>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import api from '../api';

const rows = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 15;
const scene = ref('');

async function load() {
  const data = await api.post('/admin/llm-logs', {
    page: page.value, pageSize, scene: scene.value || undefined,
  });
  rows.value = data.list;
  total.value = data.total;
}

function reload() {
  page.value = 1;
  load();
}

onMounted(load);
</script>
