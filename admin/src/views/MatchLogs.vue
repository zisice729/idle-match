<template>
  <el-card>
    <template #header>
      匹配日志
      <el-checkbox v-model="degradedOnly" style="margin-left:16px" @change="reload">只看精排降级</el-checkbox>
      <el-pagination v-model:current-page="page" :page-size="pageSize" :total="total"
        layout="total, prev, pager, next" style="float:right" @current-change="load" />
    </template>
    <el-table :data="rows" border size="small">
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column prop="demandId" label="需求" width="70" />
      <el-table-column prop="recallSource" label="召回来源" width="110" />
      <el-table-column prop="recallCount" label="召回数" width="80" />
      <el-table-column label="精排" width="130">
        <template #default="{ row }">
          <el-tag v-if="row.rankDegraded" type="warning" size="small">降级</el-tag>
          <span v-else>{{ row.llmModel }} / {{ row.promptVersion }}</span>
        </template>
      </el-table-column>
      <el-table-column label="耗时(ms)" width="110">
        <template #default="{ row }">{{ row.recallCostMs ?? '-' }} / {{ row.rankCostMs ?? '-' }}</template>
      </el-table-column>
      <el-table-column label="Top5" show-overflow-tooltip>
        <template #default="{ row }">
          {{ (row.top5Items || []).map((t) => `#${t.item_id}(${t.score})`).join(' ') }}
        </template>
      </el-table-column>
      <el-table-column label="点击" width="70">
        <template #default="{ row }">
          <el-tag v-if="row.clicked" type="success" size="small">已点击</el-tag>
          <span v-else style="color:#c0c4cc">-</span>
        </template>
      </el-table-column>
      <el-table-column label="确认" width="80">
        <template #default="{ row }">
          <el-tag v-if="row.confirmedItemId" type="success" size="small">#{{ row.confirmedItemId }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="createdAt" label="时间" width="160" />
    </el-table>
  </el-card>
</template>

<script setup>
import { ref, onMounted, watch } from 'vue';
import api from '../api';

const rows = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const degradedOnly = ref(false);

async function load() {
  const data = await api.post('/admin/match-logs', {
    page: page.value, pageSize, degradedOnly: degradedOnly.value || undefined,
  });
  rows.value = data.list;
  total.value = data.total;
}

function reload() {
  page.value = 1;
  load();
}

watch(degradedOnly, reload);
onMounted(load);
</script>
