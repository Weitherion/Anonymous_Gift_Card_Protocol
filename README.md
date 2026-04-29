# Anonymous Gift Card Protocol

匿名礼品卡协议。

一种匿名且灵活的礼品卡购买与支付协议。


用户A购买礼品卡，并转交给用户B使用流程：

1. 用户A充值（Sol/USDC），可任意金额，得到一个secretCode；
2. 将secretCode传递给用户B（链下进行）；
3. 用户B使用secretCode 匿名验证所有权（ZK proof），验证成功即可使用礼品卡消费。


## Merkle Tree & ZK

### ZK匿名

所有权不再绑定地址，而是secretCode。

> 所有权不再代表“谁拥有”，而是代表“谁知道一个秘密（secret）”。

commitment -- 一张固定金额的票据，

amount -- 固定面额：[10000, 1000, 100, 50, 20, 10, 5, 1]

secretCode -- 密钥，也是资金所有权。

购买了礼品卡的用户，只需要将得到的 secretCode 交给其他用户，其他用户只用 secretCode 即可解析出可用的 Commitments，从而验证并消费。



### 隐私资金池

资金池 = 一组共享资金 + 一棵对应的 Merkle Tree + 一套规则



#### 生成Merkle tree

链上维护 Merkle Tree 状态

链上计算/更新 root

链下重建完整树并生成 proof



commitment = 匿名存款凭证

secretCode = 取款密码

nullifierHash = 一次性核销码

使用commitment做为叶子节点生成merkle树

```js
// 随机生成密钥
secretCode = random()
// commitment用来验证交易是否存在
commitment = hash(secretCode, amount, token, noteIndex)
// nullifierHash用来记录该commitment是否使用过
nullifierHash = hash(secretCode, noteIndex, "nullifier")
```



所有钱进一个pool，每个 commitment 代表一张“可提取 amount 的票”，也是一个叶子节点。

> 类似 Tornado Cash

```js
// 用户充值时，链上自动更新Merkle tree，用commitment做为叶子节点，
user deposit(amount, commitment)
  -> program verifies funds transferred
  -> program inserts commitment into on-chain tree
  -> program updates root
```



因为要保证deposit和update tree root的原子性，merkle tree的状态必须在链上更新，但整棵树都放在链上消耗太大，所以链上维护 Merkle Tree 时，通常不存所有叶子节点，只存更新root必要的数据：

```
currentRoot
nextLeafIndex
filledSubtrees[depth]
最近若干 historicalRoots
```

> 其中 `filledSubtrees` 用来增量更新 root，不需要保存完整 leaves。
>
> 链上不需要知道所有历史 leaf，只需要能安全地产生新的 root。



#### 扫描secretCode下的commitments

前端自动扫描

```js
for noteIndex in 0..MAX_INDEX:
  for token in [USDC, SOL]:
    for amount in [10000, 1000, 100, 50, 20, 10, 5, 1]:
      commitment = hash(secretCode, amount, token, noteIndex)
      和链上 commitment events / indexer 对比，确定commitment是否存在
```

noteIndex 是从同一个 secretCode 派生多个 commitment 的序号，noteIndex最大值为100。

或者说：secretCode + noteIndex 可以确定一个唯一的 commitment。

```shell
1. A 充值后得到一个secret
2. A 把一个 secret 给 B
3. B 导入 secret，前端自动扫描并显示这个 secret 可消费的所有 commitments
5. B 可以指定金额和接收地址消费
6. 找零，找零的commitments继续归属于同一个 secret
```



#### 验证并使用secretCode

1. 用户输入 secretCode ，前端生成 proof
2. 链上验证 proof
3. 链上检查 nullifierHash 未使用
4. 标记 nullifierHash 已使用
5. 转账给接收地址



##### 验证Proof

```js
// 验证proof，commitment = leaf
// proof由前端生成
fn verify_proof(leaf, proof, root) -> bool
```

这样不会知道是哪一个用户，或者哪一笔存款。

```js
// 所有leaf
leaves = [commitment1, commitment2, ...]
// 当前用户的leaf
myLeaf = hash(secret + amount)

import { MerkleTree } from "merkletreejs";
import keccak256 from "keccak256";
// 所有 commitments（注意：必须顺序一致！）
const leaves = commitments.map(x => keccak256(x));
// 创建树
const tree = new MerkleTree(leaves, keccak256, {
  sortPairs: true
});
// root
const root = tree.getHexRoot();
console.log("Root:", root);

// 生成 proof
const leaf = keccak256(myCommitment);
const proof = tree.getHexProof(leaf);
console.log("Proof:", proof);
```



##### 链下的工作

生成消费时的 Merkle proof 需要所有 leaves 或至少需要完整树数据。所以链下会：

\- 监听所有 Deposit events

\- 保存所有 commitments

\- 重建 Merkle Tree

\- 生成 Merkle proof











## 后期扩展

1. multi pool （USDT， USDC）等，交叉取现。

