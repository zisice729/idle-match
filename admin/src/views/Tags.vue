<template>
  <el-card>
    <template #header>标签词典（改规范值/合并后自动归一化回写物品标签）</template>
    <el-table :data="rows" border size="small">
      <el-table-column prop="id" label="ID" width="60" />
      <el-table-column prop="tagType" label="类型" width="120" />
      <el-table-column prop="canonicalValue" label="规范值" width="140" />
      <el-table-column label="同义别名">
        <template #default="{ row }">
          <el-tag v-for="a in row.aliases || []" :key="a" size="small" style="margin-right:6px">{{ a }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="hitCount" label="命中次数" width="90" />
      <el-table-column prop="source" label="来源" width="80" />
      <el-table-column label="操作" width="170">
        <template #default="{ row }">
          <el-button size="small" @click="openEdit(row)">编辑</el-button>
          <el-button size="small" type="warning" @click="openMerge(row)">并入…</el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog v-model="editVisible" title="编辑词典条目" width="480px">
      <el-form label-width="90px">
        <el-form-item label="规范值">
          <el-input v-model="editForm.canonicalValue" />
        </el-form-item>
        <el-form-item label="别名（逗号分隔）">
          <el-input v-model="editForm.aliasesText" placeholder="如：小冰箱,迷你冷藏箱" />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="editVisible = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="saveEdit">保存并归一化</el-button>
      </template>
    </el-dialog>

    <el-dialog v-model="mergeVisible" title="并入其他规范值" width="480px">
      <el-form label-width="110px">
        <el-form-item :label="`「${mergeRow?.canonicalValue}」并入`">
          <el-select v-model="mergeTargetId" filterable style="width:100%">
            <el-option v-for="t in mergeCandidates" :key="t.id"
              :label="`${t.tagType} / ${t.canonicalValue}`" :value="t.id" />
          </el-select>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="mergeVisible = false">取消</el-button>
        <el-button type="warning" :loading="saving" @click="saveMerge">合并并归一化</el-button>
      </template>
    </el-dialog>
  </el-card>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import { ElMessage } from 'element-plus';
import api from '../api';

const rows = ref([]);
const editVisible = ref(false);
const mergeVisible = ref(false);
const saving = ref(false);
const editRow = ref(null);
const editForm = ref({ canonicalValue: '', aliasesText: '' });
const mergeRow = ref(null);
const mergeTargetId = ref(null);

const mergeCandidates = computed(() =>
  rows.value.filter((t) => t.id !== mergeRow.value?.id && t.tagType === mergeRow.value?.tagType)
);

async function load() {
  rows.value = await api.post('/admin/tags');
}

function openEdit(row) {
  editRow.value = row;
  editForm.value = {
    canonicalValue: row.canonicalValue,
    aliasesText: (row.aliases || []).join(','),
  };
  editVisible.value = true;
}

async function saveEdit() {
  saving.value = true;
  try {
    const aliases = editForm.value.aliasesText
      .split(/[,，]/).map((s) => s.trim()).filter(Boolean);
    const res = await api.post('/admin/tags/update', {
      id: editRow.value.id,
      canonicalValue: editForm.value.canonicalValue || undefined,
      aliases,
    });
    ElMessage.success(`已更新，归一化回写 ${res.normalized} 件物品`);
    editVisible.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

function openMerge(row) {
  mergeRow.value = row;
  mergeTargetId.value = null;
  mergeVisible.value = true;
}

async function saveMerge() {
  if (!mergeTargetId.value) return;
  saving.value = true;
  try {
    const res = await api.post('/admin/tags/update', {
      id: mergeRow.value.id, mergeIntoId: mergeTargetId.value,
    });
    ElMessage.success(`已并入「${res.target.canonicalValue}」，回写 ${res.normalized} 件物品`);
    mergeVisible.value = false;
    await load();
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>
