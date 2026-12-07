<script setup>
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { ElMessage } from 'element-plus';
import api from '../api';

const router = useRouter();
const form = ref({ title: '', description: '', category: '' });
const images = ref([]);
const submitting = ref(false);
const extracting = ref(false);
const result = ref(null);

const CATEGORIES = ['教材', '电子产品', '生活用品', '服饰', '运动用品', '美妆', '其他'];

/** 手动上传：走 /items/upload-image（multer 字段名 file），POST-only */
async function customUpload({ file, onSuccess }) {
  const fd = new FormData();
  fd.append('file', file);
  try {
    const data = await api.post('/items/upload-image', fd);
    images.value.push(data.url);
    onSuccess(data);
    ElMessage.success('图片上传成功');
  } catch (e) {
    /* 拦截器已提示 */
  }
}

async function submit() {
  const f = form.value;
  if (!f.title || !f.description) return ElMessage.warning('标题和描述都要填哦');
  submitting.value = true;
  try {
    const data = await api.post('/items/create', {
      title: f.title,
      description: f.description,
      category: f.category || undefined,
      images: images.value,
    });
    // 等待 LLM 提取完成（轮询详情，最多 3 次）
    extracting.value = true;
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 2500));
      try {
        const detail = await api.post('/items/detail', { id: data.id });
        if (detail.status !== 'pending_extract') {
          result.value = detail;
          break;
        }
      } catch (e) { /* 忽略轮询失败 */ }
    }
    ElMessage.success('发布成功！' + (result.value && result.value.tagStatus === 'extracted' ? 'AI 已完成标签提取' : ''));
    setTimeout(() => router.push(`/items/${data.id}`), 1200);
  } finally {
    submitting.value = false;
    extracting.value = false;
  }
}
</script>

<template>
  <el-card>
    <h2 style="margin-top: 0">📦 发布闲置</h2>
    <el-alert type="info" :closable="false" style="margin-bottom: 16px"
      title="描述越详细，AI 提取的标签越准确，匹配效果越好。例如：品牌、成色、使用时长、使用场景、转让原因。" />

    <el-form label-width="90px" style="max-width: 640px">
      <el-form-item label="标题"><el-input v-model="form.title" maxlength="50" show-word-limit placeholder="一句话说清是什么" /></el-form-item>
      <el-form-item label="类别">
        <el-select v-model="form.category" placeholder="可不选，AI 会自动识别" clearable style="width: 220px">
          <el-option v-for="c in CATEGORIES" :key="c" :label="c" :value="c" />
        </el-select>
      </el-form-item>
      <el-form-item label="描述">
        <el-input v-model="form.description" type="textarea" :rows="5" maxlength="2000" show-word-limit
          placeholder="例：小米护眼台灯，宿舍学习用了一年，三档亮度，九成新，毕业带不走便宜出" />
      </el-form-item>
      <el-form-item label="图片">
        <div class="img-row">
          <div v-for="(img, i) in images" :key="img" class="img-item">
            <el-image :src="img" fit="cover" class="img-prev" />
            <el-button class="img-del" size="small" type="danger" circle @click="images.splice(i, 1)">×</el-button>
          </div>
          <el-upload v-if="images.length < 3" :http-request="customUpload" accept="image/jpeg,image/png,image/webp" :show-file-list="false">
            <div class="img-add">＋<br /><span>上传图片</span></div>
          </el-upload>
          <span class="img-tip">最多 3 张（jpg/png/webp，≤5MB）</span>
        </div>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" size="large" :loading="submitting || extracting" @click="submit">
          {{ extracting ? 'AI 正在提取标签…' : '发布（AI 自动打标签）' }}
        </el-button>
      </el-form-item>
    </el-form>

    <el-result v-if="result" icon="success" title="发布完成"
      :sub-title="`AI 识别：${result.category || '未识别'} / ${result.conditionLevel || '成色待定'}`" />
  </el-card>
</template>

<style scoped>
.img-row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.img-item { position: relative; }
.img-prev { width: 84px; height: 84px; border-radius: 6px; }
.img-del { position: absolute; top: -6px; right: -6px; }
.img-add { width: 84px; height: 84px; border: 1px dashed #c0c4cc; border-radius: 6px; display: flex; flex-direction: column; align-items: center; justify-content: center; color: #999; font-size: 22px; cursor: pointer; }
.img-add span { font-size: 12px; }
.img-tip { font-size: 12px; color: #aaa; }
</style>
