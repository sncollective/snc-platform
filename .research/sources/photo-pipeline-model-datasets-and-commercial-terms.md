---
kind: source
fetched: 2026-12-16T17:14:00Z
version: "Upstream README and LICENSE.md files fetched 2026-12-16 from BiRefNet, U-2-Net, and DIS repositories"
source_url: https://raw.githubusercontent.com/ZhengPeng7/BiRefNet/main/README.md
status: active
---

# Upstream Model Training Datasets and Commercial-Use Statements (`BiRefNet`, `U-2-Net`, `DIS`)

Direct raw-file verification fetched via HTTP on 2026-12-16 UTC from `ZhengPeng7/BiRefNet`, `xuebinqin/U-2-Net`, and `xuebinqin/DIS`.

<span id="s1"></span>
> **Commercial use of the released weights**
>
> **Short answer: yes, the released weights may be used commercially**, provided you comply with the [**MIT License**](https://opensource.org/license/mit). You do **not** need to comply with, or obtain permission under, the terms of the training datasets, even though some of them are non-commercial / research-only.
>
> The reasons, what this does not cover, and the disclaimer (this is the author's own assessment, **not legal advice**) are in [Commercial Use of the Released Weights](#commercial-use-of-the-released-weights).

Scope: Verbatim from `https://raw.githubusercontent.com/ZhengPeng7/BiRefNet/main/README.md` (HTTP 200, lines 50–54). Establishes both the author's explicit commercial-use grant under MIT and the author's explicit acknowledgment that some training datasets are non-commercial / research-only and that the author's reasoning is not legal advice.

<span id="s2"></span>
> **(2021-Feb-06)** Recently, some people asked the problem of using U-2-Net for human segmentation, so we trained another example model for human segemntation based on [**Supervisely Person Dataset**](https://supervise.ly/explore/projects/supervisely-person-dataset-23304/datasets).
>
> [**Notes: Due to the labeling accuracy of the Supervisely Person Dataset, the human segmentation model (u2net_human_seg.pth) here won't give you hair-level accuracy. But it should be more robust than u2net trained with DUTS-TR dataset on general human segmentation task. It can be used for human portrait segmentation, human body segmentation, etc.**](https://github.com/NathanUA/U-2-Net)
>
> 2. Download the pre-trained model u2net.pth (176.3 MB) from GoogleDrive or Baidu Pan or u2netp.pth (4.7 MB) from GoogleDrive or Baidu Pan and put it into the dirctory './saved_models/u2net/' and './saved_models/u2netp/'

Scope: Verbatim from `https://raw.githubusercontent.com/xuebinqin/U-2-Net/master/README.md` (HTTP 200, lines 111, 116, and 184). Establishes the named training datasets for `u2net` (`DUTS-TR`) and `u2net_human_seg` (`Supervisely Person Dataset`), plus distribution of `u2net.pth` and `u2netp.pth` via Google Drive / Baidu Pan links. Does not independently verify the license terms of `DUTS-TR`, `Supervisely Person Dataset`, or the standalone checkpoint files downloaded by `rembg`.

<span id="s3"></span>
> ** (2022-Aug.-17)** The optimized model for general use of our IS-Net is now released: `isnet-general-use.pth` (for general use, this is NOT DIS V2.0.) from (Google Drive) or (Baidu Pan), please feel free to try it with the newly created simple `inference.py` code on your own datasets.
>
> Notes for official DIS group: Currently, the released DIS deep model is the academic version that was trained with DIS V1.0, which includes very few animal, human, cars, etc.
>
> Our code and evaluation metric use Apache License 2.0. The Terms of use for our DIS5K dataset is provided as [DIS5K-Dataset-Terms-of-Use.pdf](DIS5K-Dataset-Terms-of-Use.pdf).

Scope: Verbatim from `https://raw.githubusercontent.com/xuebinqin/DIS/main/README.md` (HTTP 200, lines 28, 33, and 170). Line 33 describes the earlier DIS V1.0 academic model, whereas line 28 separately announces `isnet-general-use.pth` via Google Drive / Baidu Pan without calling it an academic version. Line 170 explicitly scopes the Apache-2.0 statement to code and evaluation metrics while placing the DIS5K dataset under separate Terms of Use.

<span id="s4"></span>
> Apache License
> Version 2.0, January 2004
> http://www.apache.org/licenses/

Scope: Verbatim from `https://raw.githubusercontent.com/xuebinqin/DIS/main/LICENSE.md` (HTTP 200; note that `main/LICENSE` returns HTTP 404 while `main/LICENSE.md` holds the full Apache License 2.0 text). Establishes that the `xuebinqin/DIS` repository carries a standalone Apache-2.0 `LICENSE.md` file, while `README.md` line 170 scopes Apache-2.0 to code and evaluation metrics and attaches separate Terms of Use to the `DIS5K` dataset (leaving pretrained `isnet-general-use.pth` Google Drive/Baidu weights without an explicit commercial weight grant).
