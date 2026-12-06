<template>
  <el-card>
    <template #header>
      待人工补标签物品（LLM 提取失败降级）
      <el-pagination v-model:current-page="page" :page-size="pageSize" :total="total"
        layout="total, prev, pager, next" style="float:right" @current-change="load" />
    </template>
    <el-table :data="rows" border size="small">
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="title" label="标题" width="180" />
      <el-table-column prop="description" label="原始描述" show-overflow-tooltip />
      <el-table-column prop="status" label="状态" width="120" />
      <el-table-column label="操作" width="110">
        <template #default="{ row }">
          <el-button size="small" type="primary" @click="openFix(row)">修正标签</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="fixVisible" title="人工修正标签" width="560px">
      <el-descriptions :column="1" border style="margin-bottom:12px">
        <el-descriptions-item label="物品">{{ fixRow?.title }}</el-descriptions-item>
        <el-descriptions-item label="描述">{{ fixRow?.description }}</el-descriptions-item>
      </el-descriptions>
      <el-form label-width="90px">
        <el-form-item label="类别">
          <el-select v-model="fixForm.category" clearable style="width:100%">
            <el-option v-for="c in categories" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="成色">
          <el-select v-model="fixForm.conditionLevel" clearable style="width:100%">
            <el-option v-for="c in conditions" :key="c" :label="c" :value="c" />
          </el-select>
        </el-form-item>
        <el-form-item label="场景（逗号分隔）">
          <el-input v-model="fixForm.scenariosText" placeholder="宿舍使用,学习照明" />
        </el-form-item>
        <el-form-item label="摘要">
          <el-input v-model="fixForm.summary" maxlength="200" show-word-limit />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="fixVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveFix">保存</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<script setup>
import { ref, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import api from '../api';

const rows = ref([]);
const total = ref(0);
const page = ref(1);
const pageSize = 10;
const fixVisible = ref(false);
const saving = ref(false);
const fixRow = ref(null);
const fixForm = ref({});
const categories = ['教材', '电子产品', '生活用品', '服饰', '运动用品', '美妆', '其他'];
const conditions = ['全新', '九成新', '八成新及以下', '需维修'];

async function load() {
  const data = await api.post('/admin/items/pending-tags', { page: page.value, pageSize });
  rows.value = data.list;
  total.value = data.total;
}

function openFix(row) {
  fixRow.value = row;
  fixForm.value = {
    category: row.category || '',
    conditionLevel: row.conditionLevel || '',
    scenariosText: (row.scenarios || []).join(','),
    summary: row.summary || '',
  };
  fixVisible.value = true;
}

async function saveFix() {
  saving.value = true;
  try {
    const scenarios = fixForm.value.scenariosText
      .split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    await api.post('/admin/items/fix-tags', {
      id: fixRow.value.id,
      category: fixForm.value.category || undefined,
      conditionLevel: fixForm.value.conditionLevel || undefined,
      scenarios: scenarios.length ? scenarios : undefined,
      summary: fixForm.value.summary || undefined,
    });
    ElMessage.success('已修正');
    fixVisible.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>
