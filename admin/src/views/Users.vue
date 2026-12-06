<template>
  <el-card>
    <template #header>
      用户管理
      <el-input v-model="keyword" placeholder="学号/昵称/邮箱搜索" style="width:220px; margin-left:16px"
        clearable @keyup.enter="reload" @clear="reload" />
      <el-button style="margin-left:8px" @click="reload">搜索</el-button>
      <el-pagination v-model:current-page="page" :page-size="pageSize" :total="total"
        layout="total, prev, pager, next" style="float:right" @current-change="load" />
    </template>
    <el-table :data="rows" border size="small">
      <el-table-column prop="id" label="ID" width="70" />
      <el-table-column prop="studentNo" label="学号" width="120" />
      <el-table-column prop="nickname" label="昵称" width="140" />
      <el-table-column prop="email" label="邮箱" show-overflow-tooltip />
      <el-table-column prop="role" label="角色" width="90" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.status === 'active' ? 'success' : 'danger'" size="small">
            {{ row.status === 'active' ? '正常' : '已封禁' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="createdAt" label="注册时间" width="160" />
      <el-table-column label="操作" width="110">
        <template #default="{ row }">
          <el-button v-if="row.status === 'active' && row.role !== 'admin'" size="small" type="danger"
            @click="setStatus(row, 'banned')">封禁</el-button>
          <el-button v-else-if="row.status === 'banned'" size="small" type="success"
            @click="setStatus(row, 'active')">解封</el-button>
        </template>
      </el-table-column>
    </el-table>
  </el-card>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { ElMessage, ElMessageBox } from 'element-plus';
import api from '../api';

const rows = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const keyword = ref('');

async function load() {
  const data = await api.post('/admin/users', {
    page: page.value, pageSize, keyword: keyword.value || undefined,
  });
  rows.value = data.list;
  total.value = data.total;
}

function reload() {
  page.value = 1;
  load();
}

async function setStatus(row, status) {
  const action = status === 'banned' ? '封禁' : '解封';
  await ElMessageBox.confirm(`确定${action}用户「${row.nickname}」？`, '确认', { type: 'warning' });
  await api.post('/admin/users/status', { id: row.id, status });
  ElMessage.success(`已${action}`);
  await load();
}

onMounted(load);
</script>
