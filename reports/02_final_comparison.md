| metric | Logistic Regression | Naive Bayes | Linear SVM |
|---|---|---|---|
| best params | C=10, class_weight=None, ngram_range=(1, 2) | alpha=0.01, fit_prior=False, ngram_range=(1, 2) | C=1, class_weight=None, ngram_range=(1, 2) |
| accuracy | 0.9598 | 0.9246 | 0.9597 |
| precision (neg) | 0.9003 | 0.6983 | 0.8949 |
| recall (neg) | 0.8361 | 0.9146 | 0.8420 |
| F1 (neg) | 0.8670 | 0.7920 | 0.8676 |
| precision (pos) | 0.9699 | 0.9831 | 0.9709 |
| recall (pos) | 0.9828 | 0.9265 | 0.9816 |
| F1 (pos) | 0.9763 | 0.9540 | 0.9762 |
| macro-F1 | 0.9216 | 0.8730 | 0.9219 |
| ROC-AUC | 0.9856 | 0.9741 | 0.9848 |
| train macro-F1 (CV folds) | 0.9856 | 0.8968 | 0.9896 |
| CV macro-F1 | 0.9221 | 0.8769 | 0.9218 |
| CV macro-F1 std | 0.0012 | 0.0011 | 0.0014 |
| train − CV gap | 0.0635 | 0.0199 | 0.0677 |
| mean fit time (s) | 17.7292 | 1.3135 | 6.3787 |

Baseline 'always positive' on the test set: accuracy 0.8432, macro-F1 0.4575.
