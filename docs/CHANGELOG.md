# 更新日志

## [0.1] - 2026-10-26

首个可用版本。

### 功能
- 框选消除：多矩形框选、拖动移动、逐项删除、撤销/重做、缩放平移
- 双引擎：**AI 精细**（LaMa / ONNX Runtime WASM）与**快速本地**（多尺度 PatchMatch）
- 无损导出 PNG；框外像素逐字节保持不变

### 关键实测（决定了技术路线）
| 方案 | 框内 PSNR | 单次耗时 | 结论 |
| --- | --- | --- | --- |
| Criminisi 样例填充（纯 JS） | 23.1 dB | 43 s | 太慢且糊，弃用 |
| 多尺度 PatchMatch + 加权平均 | 21.2 dB | 0.5 s | 纹理被平均成平板灰，弃用 |
| 多尺度 PatchMatch + 胜者通吃 | 24.5 dB | 0.4 s | 有拼贴块，保留为「快速本地」 |
| **LaMa + 智能字迹 mask** | 32.1 dB | 19 s | mask 易过覆盖，残影 |
| **LaMa + 矩形 mask** | **46.9 / 44.6 / 42.6 dB** | 20–28 s | **采用，视觉自然** |

- 三个用例：草地缓坡 64px 艺术字 / 跨道路硬边 40px / 岩石纹理 26px，
  真值为"未加字的原图"，逐像素比对
- 框外无损：1,382,575 像素零差异

### 踩坑记录
- **LaMa 不能走 WebGPU**：FFC 的广播加法在 WebGPU 上报 `Can't perform binary op on the given tensors`，
  或输出整片泛白；必须 WASM
- **PatchMatch 的"加权平均投票"会把高频纹理平均成平板灰**，这是 v0.1 开发中最主要的返工点
- **智能字迹 mask 灵敏度 >1 会过覆盖**（几乎涂满整框），反而使 LaMa 产生残影；
  实测 sens=1 才贴合笔画，但召回不足 → 最终默认走矩形 mask
- ONNX Runtime 需要同时分发 `ort-wasm-simd-threaded.mjs` 与 `.wasm`，只给 wasm 会报
  "Failed to fetch dynamically imported module"
- 模型输出量纲不统一（0–1 或 0–255），需运行时自适应
