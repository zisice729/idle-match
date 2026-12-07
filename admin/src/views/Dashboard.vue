<template>
  <div v-if="stats">
    <!-- 时间范围 -->
    <el-card class="range-card">
      <span class="range-label">统计范围：</span>
      <el-radio-group v-model="days" @change="load">
        <el-radio-button :value="7">近 7 天</el-radio-button>
        <el-radio-button :value="30">近 30 天</el-radio-button>
        <el-radio-button :value="0">全部</el-radio-button>
      </el-radio-group>
      <span class="range-tip">物品 / 需求 / 标签为全量数据；匹配与 LLM 指标随时间范围变化</span>
    </el-card>

    <!-- 顶部指标卡 -->
    <el-row :gutter="16">
      <el-col :span="6" v-for="c in topCards" :key="c.label">
        <el-card><el-statistic :title="c.label" :value="c.value" /></el-card>
      </el-col>
    </el-row>

    <el-row :gutter="16" style="margin-top:16px">
      <el-col :span="12">
        <el-card header="物品与标签状态">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="物品总数">{{ stats.items.total }}</el-descriptions-item>
            <el-descriptions-item label="在售中">{{ stats.items.onSale }}</el-descriptions-item>
            <el-descriptions-item label="已交接">{{ stats.items.handedOver }}</el-descriptions-item>
            <el-descriptions-item label="AI 已提取标签">{{ stats.items.tagExtracted }}</el-descriptions-item>
            <el-descriptions-item label="管理端人工修正">{{ stats.items.tagFixed }}</el-descriptions-item>
            <el-descriptions-item label="提取失败待人工补充">{{ stats.items.tagPending }}</el-descriptions-item>
          </el-descriptions>
        </el-card>
      </el-col>
      <el-col :span="12">
        <el-card header="匹配链路指标">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="匹配执行次数">{{ stats.match.total }}</el-descriptions-item>
            <el-descriptions-item label="LLM 精排降级次数">{{ stats.match.degraded }}</el-descriptions-item>
            <el-descriptions-item label="用户打开过结果页">{{ stats.match.clicked }}</el-descriptions-item>
            <el-descriptions-item label="用户确认过交换">{{ stats.match.confirmed }}</el-descriptions-item>
            <el-descriptions-item label="平均召回耗时">{{ stats.match.avgRecallMs }} ms</el-descriptions-item>
            <el-descriptions-item label="平均精排耗时">{{ stats.match.avgRankMs }} ms</el-descriptions-item>
            <el-descriptions-item label="低质量反馈">{{ stats.match.lowQuality }}</el-descriptions-item>
            <el-descriptions-item label="需求成交 / 总数">{{ stats.demands.completed }} / {{ stats.demands.total }}</el-descriptions-item>
          </el-descriptions>
          <div style="margin-top:12px">
            <el-tag v-for="r in stats.match.recallSource" :key="r.source" style="margin-right:8px"
              :type="r.source === 'hybrid' ? 'success' : 'warning'">
              召回来源 {{ r.source }}: {{ r.count }}
            </el-tag>
          </div>
        </el-card>
      </el-col>
    </el-row>

    <el-row style="margin-top:16px">
      <el-col :span="24">
        <el-card header="LLM 调用统计（按场景）">
          <el-table :data="llmStats" border size="small">
            <el-table-column prop="scene" label="场景" width="120" />
            <el-table-column prop="total" label="总调用" width="90" />
            <el-table-column prop="success" label="成功" width="90" />
            <el-table-column prop="degraded" label="降级" width="90" />
            <el-table-column label="平均耗时" width="110">
              <template #default="{ row }">{{ row.avgCostMs }} ms</template>
            </el-table-column>
            <el-table-column prop="inputTokens" label="输入 tokens" />
            <el-table-column prop="outputTokens" label="输出 tokens" />
          </el-table>
        </el-card>
      </el-col>
    </el-row>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue';
import api from '../api';

const stats = ref(null);
const llmStats = ref([]);
const days = ref(7);

const topCards = computed(() => stats.value ? [
  { label: '物品总数', value: stats.value.items.total },
  { label: '需求总数', value: stats.value.demands.total },
  { label: '匹配次数', value: stats.value.match.total },
  { label: '确认交换数', value: stats.value.match.confirmed },
] : []);

async function load() {
  const data = await api.post('/admin/match-stats', days.value ? { days: days.value } : {});
  stats.value = data;
}

onMounted(async () => {
  await load();
  llmStats.value = await api.post('/admin/llm-stats');
});
</script>

<style scoped>
.range-card { margin-bottom: 16px; }
.range-label { font-size: 14px; color: #606266; margin-right: 4px; }
.range-tip { margin-left: 16px; font-size: 12px; color: #a8abb2; }
</style>
