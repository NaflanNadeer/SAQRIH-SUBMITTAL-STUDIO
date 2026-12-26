FROM python:3.13-slim@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f
COPY requirements.txt /tmp/
COPY wheels /tmp/wheels
RUN pip install --no-index --no-cache-dir --find-links=/tmp/wheels --require-hashes -r /tmp/requirements.txt
COPY --chmod=0444 check.py /check.py
COPY --chmod=0444 extract.py /extract.py
COPY --chmod=0444 assemble.py /assemble.py
COPY --chmod=0444 *.traineddata /models/
RUN chmod 0555 /models
ENV OMP_THREAD_LIMIT=1
USER 65534:65534
ENTRYPOINT ["python","-I","-B","/check.py"]
