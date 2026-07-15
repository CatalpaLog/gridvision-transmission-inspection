# 数据来源与授权登记

数据资产按批次登记原始位置、获取日期、使用范围、授权条款、转换过程、Hash清单和限制。业务页面使用内部批次名称，完整来源信息只在数据治理记录中维护。

## 登记字段

batchId、sourceName、sourceUrl、license、attribution、commercialUse、modificationAllowed、originalIds、downloadDate、hashManifest、derivedFrom、usageScope、owner、reviewStatus。

## 使用原则

- 未完成授权核验的数据只进入隔离区。
- 非商业限制数据不得进入商业训练版本。
- 派生图必须保留parentId和处理参数。
- 外部样本与现场验收数据分开统计。
- 删除或授权变化时可按批次定位全部衍生资产。
